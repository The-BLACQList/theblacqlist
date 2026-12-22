// =============================================================================
// Ticket 303: account standing (Restrict, Ban, Lift, one appeal)
// =============================================================================
// Founder rules of 2026-12-01: a person on our team decides; reports only add
// to the queue. Here: the rules helpers, the can-post check (fails closed),
// the admin actions and the outside-the-database ban steps, the review report,
// the single-post removals, and the three emails. The SQL functions are pinned
// in tests/migrations/account-standing.test.ts.

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  getAdminSession: vi.fn(),
  getAdminRole: vi.fn(async (): Promise<string | null> => null),
  writeAuditLog: vi.fn(async () => {}),
  revalidatePath: vi.fn(),
  sendEmail: vi.fn(async (_msg: Record<string, unknown>) => {}),
  cancelPlans: vi.fn(async () => ({ canceled: [] as string[] })),
  rateLimit: vi.fn(async () => true),
  user: { id: 'reporter-1' } as { id: string } | null,
  service: null as unknown,
}))

vi.mock('@/lib/admin/guard', () => ({
  getAdminSession: h.getAdminSession,
  getAdminRole: h.getAdminRole,
  writeAuditLog: h.writeAuditLog,
}))
vi.mock('next/cache', () => ({ revalidatePath: h.revalidatePath }))
vi.mock('@/lib/email/resend', () => ({ sendEmail: h.sendEmail }))
vi.mock('@/lib/services/billing/accountDeletion', () => ({
  cancelPlansForDeletedAccount: h.cancelPlans,
}))
vi.mock('@/lib/security/rate-limit', () => ({ checkRateLimit: h.rateLimit }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: h.user } }) } }),
  createServiceClient: () => h.service,
}))

import {
  ACCOUNT_CANT_POST_ERROR,
  BAN_DURATION,
  canStillAppeal,
  formatAppealDate,
  parseStandingInput,
  STANDING_REASON_PLAIN,
  standingInForce,
  type StandingRow,
} from '@/lib/account/standingRules'
import { assertCanPost, STANDING_CHECK_FAILED_ERROR } from '@/lib/account/standing'
import {
  appealReceivedAction,
  banAccountAction,
  liftStandingAction,
  restrictAccountAction,
} from '@/lib/actions/admin/accountStanding'
import { reportReviewAction } from '@/lib/actions/reviews/reportReview'
import { removeOwnerReplyAction, removeReviewAction } from '@/lib/actions/admin/removeReviewContent'
import {
  ACCOUNT_RESTRICTED_SUBJECT,
  AccountRestrictedEmail,
} from '@/lib/email/templates/account-restricted'
import { ACCOUNT_BANNED_SUBJECT, AccountBannedEmail } from '@/lib/email/templates/account-banned'
import {
  ACCOUNT_STANDING_LIFTED_SUBJECT,
  AccountStandingLiftedEmail,
} from '@/lib/email/templates/account-standing-lifted'
import { reportPriority } from '@/lib/messaging/rules'

const ADMIN = '00000000-0000-4000-8000-00000000000a'
const TARGET = '00000000-0000-4000-8000-00000000000b'
const QUEUE = '00000000-0000-4000-8000-00000000000c'
const REVIEW = '00000000-0000-4000-8000-00000000000d'

function form(fields: Record<string, string>): FormData {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  return fd
}

function row(over: Partial<StandingRow> = {}): StandingRow {
  return {
    status: 'restricted',
    reason_code: 'against_mission',
    note: 'n',
    set_at: '2026-12-01T12:00:00Z',
    appeal_until: '2026-12-15T12:00:00Z',
    appeal_received_at: null,
    lifted_at: null,
    ...over,
  }
}

/** A service client with rpc, auth.admin and a one-row standing read. */
function adminService(opts: {
  rpc?: Record<string, { data: unknown; error: { message: string } | null }>
  email?: string | null
  standing?: StandingRow | null
  updateUserError?: { message: string } | null
}) {
  const rpc = vi.fn(
    async (fn: string, _args: Record<string, unknown>) =>
      opts.rpc?.[fn] ?? { data: 'ok', error: null }
  )
  const updateUserById = vi.fn(async (_id: string, _attrs: Record<string, unknown>) => ({
    data: {},
    error: opts.updateUserError ?? null,
  }))
  const getUserById = vi.fn(async (id: string) => ({
    data: { user: { id, email: opts.email === undefined ? 'target@example.com' : opts.email } },
    error: null,
  }))
  const maybeSingle = vi.fn(async () => ({ data: opts.standing ?? null, error: null }))
  const from = vi.fn(() => ({ select: () => ({ eq: () => ({ maybeSingle }) }) }))
  h.service = { rpc, from, auth: { admin: { updateUserById, getUserById } } }
  return { rpc, updateUserById, getUserById }
}

const restrictFields = {
  user_id: TARGET,
  reason_code: 'against_mission',
  note: 'Told a customer to leave.',
}
const banFields = {
  user_id: TARGET,
  reason_code: 'hate_or_discrimination',
  note: 'Slur in a reply.',
  confirm: 'BAN',
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  h.getAdminSession.mockResolvedValue({
    user: { id: ADMIN, email: 'a@example.com' },
    role: 'admin',
  })
  h.getAdminRole.mockResolvedValue(null)
  h.cancelPlans.mockResolvedValue({ canceled: [] })
  h.rateLimit.mockResolvedValue(true)
  h.user = { id: 'reporter-1' }
})

// ── Rules ────────────────────────────────────────────────────────────────────

describe('standing rules', () => {
  it('is in force until lifted', () => {
    expect(standingInForce(null)).toBeNull()
    expect(standingInForce(row())).toBe('restricted')
    expect(standingInForce(row({ status: 'banned' }))).toBe('banned')
    expect(standingInForce(row({ lifted_at: '2026-12-02T00:00:00Z' }))).toBeNull()
  })

  it('allows one appeal within 14 days', () => {
    const inside = new Date('2026-12-10T00:00:00Z')
    expect(canStillAppeal(row(), inside)).toBe(true)
    expect(canStillAppeal(row(), new Date('2026-12-16T00:00:00Z'))).toBe(false)
    expect(canStillAppeal(row({ appeal_received_at: '2026-12-03T00:00:00Z' }), inside)).toBe(false)
    expect(canStillAppeal(row({ lifted_at: '2026-12-03T00:00:00Z' }), inside)).toBe(false)
  })

  it('formats the appeal date in Eastern time', () => {
    expect(formatAppealDate('2026-12-15T03:00:00Z')).toBe('December 14, 2026')
  })

  it('needs a known reason and a note', () => {
    expect(parseStandingInput(form({ note: 'x' }))).toEqual({
      ok: false,
      error: 'Choose a reason.',
    })
    expect(parseStandingInput(form({ reason_code: 'nope', note: 'x' }))).toHaveProperty('ok', false)
    expect(parseStandingInput(form({ reason_code: 'other', note: '   ' }))).toHaveProperty(
      'ok',
      false
    )
    expect(
      parseStandingInput(form({ reason_code: 'other', note: 'x'.repeat(1001) }))
    ).toHaveProperty('ok', false)
    expect(parseStandingInput(form({ reason_code: 'other', note: '  ok  ' }))).toEqual({
      ok: true,
      reasonCode: 'other',
      note: 'ok',
    })
  })

  it('ranks racist or discriminatory reports above everything', () => {
    expect(reportPriority('hate_or_discrimination')).toBeGreaterThan(reportPriority('harassment'))
  })
})

// ── assertCanPost ────────────────────────────────────────────────────────────

describe('assertCanPost', () => {
  function standingClient(result: { data: unknown; error: unknown }) {
    const maybeSingle = vi.fn(async () => result)
    return { from: vi.fn(() => ({ select: () => ({ eq: () => ({ maybeSingle }) }) })) } as never
  }

  it('lets an account in good standing post', async () => {
    expect(await assertCanPost('u', standingClient({ data: null, error: null }))).toBeNull()
    expect(
      await assertCanPost(
        'u',
        standingClient({ data: row({ lifted_at: '2026-12-02T00:00:00Z' }), error: null })
      )
    ).toBeNull()
  })

  it('stops a restricted or banned account', async () => {
    expect(await assertCanPost('u', standingClient({ data: row(), error: null }))).toBe(
      ACCOUNT_CANT_POST_ERROR
    )
    expect(
      await assertCanPost('u', standingClient({ data: row({ status: 'banned' }), error: null }))
    ).toBe(ACCOUNT_CANT_POST_ERROR)
  })

  it('fails closed when the check itself fails', async () => {
    expect(
      await assertCanPost('u', standingClient({ data: null, error: { message: 'down' } }))
    ).toBe(STANDING_CHECK_FAILED_ERROR)
  })
})

// ── Restrict ─────────────────────────────────────────────────────────────────

describe('restrictAccountAction', () => {
  it('refuses non-admins, yourself and other admins', async () => {
    const { rpc } = adminService({})
    h.getAdminSession.mockResolvedValueOnce(null)
    expect(await restrictAccountAction(null, form(restrictFields))).toHaveProperty('error')
    expect(await restrictAccountAction(null, form({ ...restrictFields, user_id: ADMIN }))).toEqual({
      error: expect.stringContaining('your own'),
    })
    h.getAdminRole.mockResolvedValueOnce('admin')
    expect(await restrictAccountAction(null, form(restrictFields))).toEqual({
      error: expect.stringContaining('admin role'),
    })
    expect(rpc).not.toHaveBeenCalled()
    expect(h.sendEmail).not.toHaveBeenCalled()
  })

  it('restricts through one database call, emails the reason and refreshes', async () => {
    const { rpc } = adminService({})
    const res = await restrictAccountAction(null, form({ ...restrictFields, queue_id: QUEUE }))
    expect(res).toMatchObject({ success: true })
    expect(rpc).toHaveBeenCalledWith('admin_restrict_account', {
      p_user_id: TARGET,
      p_admin_id: ADMIN,
      p_reason_code: 'against_mission',
      p_note: 'Told a customer to leave.',
      p_queue_item_id: QUEUE,
    })
    expect(h.sendEmail).toHaveBeenCalledTimes(1)
    expect(h.sendEmail.mock.calls[0]![0]).toMatchObject({
      to: 'target@example.com',
      subject: ACCOUNT_RESTRICTED_SUBJECT,
    })
    expect(h.revalidatePath).toHaveBeenCalledWith('/', 'layout')
    expect(h.revalidatePath).toHaveBeenCalledWith('/api/map/listings')
  })

  it('never emails when the database refused', async () => {
    for (const data of ['already_restricted', 'already_banned', 'something new']) {
      adminService({ rpc: { admin_restrict_account: { data, error: null } } })
      expect(await restrictAccountAction(null, form(restrictFields))).toHaveProperty('error')
    }
    adminService({ rpc: { admin_restrict_account: { data: null, error: { message: 'boom' } } } })
    expect(await restrictAccountAction(null, form(restrictFields))).toHaveProperty('error')
    expect(h.sendEmail).not.toHaveBeenCalled()
  })

  it('drops a queue id that is not a uuid', async () => {
    const { rpc } = adminService({})
    await restrictAccountAction(null, form({ ...restrictFields, queue_id: 'nope' }))
    expect(rpc.mock.calls[0]![1].p_queue_item_id).toBeNull()
  })
})

// ── Ban ──────────────────────────────────────────────────────────────────────

describe('banAccountAction', () => {
  it('needs BAN typed to confirm', async () => {
    const { rpc } = adminService({})
    expect(await banAccountAction(null, form({ ...banFields, confirm: 'ban please' }))).toEqual({
      error: 'Type BAN to confirm.',
    })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('bans, blocks sign-in, signs out, cancels the plan, then emails once', async () => {
    const { rpc, updateUserById } = adminService({})
    h.cancelPlans.mockResolvedValue({ canceled: ['sub_1'] })
    const res = await banAccountAction(null, form(banFields))
    expect(res).toMatchObject({ success: true })
    expect(rpc.mock.calls.map((c) => c[0])).toEqual(['admin_ban_account', 'admin_end_sessions'])
    expect(updateUserById).toHaveBeenCalledWith(TARGET, { ban_duration: BAN_DURATION })
    expect(BAN_DURATION).toBe('876000h')
    expect(h.cancelPlans).toHaveBeenCalledWith(
      h.service,
      { id: TARGET, email: 'target@example.com' },
      {
        reason: 'account_banned',
      }
    )
    expect(h.sendEmail).toHaveBeenCalledTimes(1)
    const sent = h.sendEmail.mock.calls[0]![0] as unknown as {
      subject: string
      react: React.ReactElement
    }
    expect(sent.subject).toBe(ACCOUNT_BANNED_SUBJECT)
    expect(renderToStaticMarkup(sent.react)).toContain('no refund')
    expect(h.writeAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'ban_account_signin_blocked' })
    )
  })

  it('re-runs the outside steps for an account already banned, with no second email', async () => {
    const { updateUserById } = adminService({
      rpc: { admin_ban_account: { data: 'already_banned', error: null } },
    })
    const res = await banAccountAction(null, form(banFields))
    expect(res).toMatchObject({ success: true, message: expect.stringContaining('Already banned') })
    expect(updateUserById).toHaveBeenCalled()
    expect(h.cancelPlans).toHaveBeenCalled()
    expect(h.sendEmail).not.toHaveBeenCalled()
  })

  it('says which step failed and sends no email', async () => {
    adminService({ updateUserError: { message: 'auth down' } })
    expect(await banAccountAction(null, form(banFields))).toEqual({
      error: expect.stringContaining('sign-in'),
    })
    expect(h.cancelPlans).not.toHaveBeenCalled()

    adminService({ rpc: { admin_end_sessions: { data: null, error: { message: 'x' } } } })
    expect(await banAccountAction(null, form(banFields))).toEqual({
      error: expect.stringContaining('sessions'),
    })

    adminService({})
    h.cancelPlans.mockRejectedValueOnce(new Error('stripe down'))
    expect(await banAccountAction(null, form(banFields))).toEqual({
      error: expect.stringContaining('paid plan'),
    })
    expect(h.sendEmail).not.toHaveBeenCalled()
  })

  it('stops before the outside steps when the database refused', async () => {
    const { updateUserById } = adminService({
      rpc: { admin_ban_account: { data: null, error: { message: 'x' } } },
    })
    expect(await banAccountAction(null, form(banFields))).toHaveProperty('error')
    expect(updateUserById).not.toHaveBeenCalled()
  })
})

// ── Lift and appeal ──────────────────────────────────────────────────────────

describe('liftStandingAction', () => {
  it('needs a note', async () => {
    const { rpc } = adminService({ standing: row() })
    expect(await liftStandingAction(null, form({ user_id: TARGET, note: ' ' }))).toHaveProperty(
      'error'
    )
    expect(rpc).not.toHaveBeenCalled()
  })

  it('lifts a restriction without touching sign-in', async () => {
    const { rpc, updateUserById } = adminService({ standing: row() })
    expect(
      await liftStandingAction(null, form({ user_id: TARGET, note: 'Talked it through.' }))
    ).toMatchObject({
      success: true,
    })
    expect(rpc).toHaveBeenCalledWith('admin_lift_standing', {
      p_user_id: TARGET,
      p_admin_id: ADMIN,
      p_note: 'Talked it through.',
    })
    expect(updateUserById).not.toHaveBeenCalled()
    expect(h.sendEmail.mock.calls[0]![0]).toMatchObject({
      subject: ACCOUNT_STANDING_LIFTED_SUBJECT,
    })
  })

  it('lifting a ban lets them sign in again', async () => {
    const { updateUserById } = adminService({ standing: row({ status: 'banned' }) })
    await liftStandingAction(null, form({ user_id: TARGET, note: 'Appeal upheld.' }))
    expect(updateUserById).toHaveBeenCalledWith(TARGET, { ban_duration: 'none' })
  })

  it('refuses an account in good standing', async () => {
    const { rpc } = adminService({ standing: null })
    expect(await liftStandingAction(null, form({ user_id: TARGET, note: 'x' }))).toEqual({
      error: 'This account is in good standing.',
    })
    expect(rpc).not.toHaveBeenCalled()
  })
})

describe('appealReceivedAction', () => {
  it('records the one appeal and explains each refusal', async () => {
    adminService({})
    expect(await appealReceivedAction(null, form({ user_id: TARGET }))).toMatchObject({
      success: true,
    })
    for (const [data, words] of [
      ['already_received', 'only one'],
      ['too_late', '14 days'],
      ['not_found', 'good standing'],
    ]) {
      adminService({ rpc: { admin_standing_appeal_received: { data, error: null } } })
      expect(await appealReceivedAction(null, form({ user_id: TARGET }))).toEqual({
        error: expect.stringContaining(words!),
      })
    }
  })
})

// ── Review reports ───────────────────────────────────────────────────────────

function reportService(review: Record<string, unknown> | null, insertError: unknown = null) {
  const insert = vi.fn(async (_row: Record<string, unknown>) => ({ error: insertError }))
  const from = vi.fn((table: string) =>
    table === 'moderation_queue'
      ? { insert }
      : { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: review }) }) }) }
  )
  h.service = { from }
  return insert
}

const publishedReview = {
  id: REVIEW,
  status: 'published',
  listing_id: 'listing-1',
  reviewer_user_id: 'reviewer-1',
  owner_response: 'Thanks',
  listings: { owner_user_id: 'owner-1' },
}

describe('reportReviewAction', () => {
  it('asks signed-out people to sign in', async () => {
    h.user = null
    expect(await reportReviewAction(null, form({ review_id: REVIEW, reason: 'spam' }))).toEqual({
      error: expect.stringContaining('sign in'),
    })
  })

  it('queues a review report for an admin, racist reports first', async () => {
    const insert = reportService(publishedReview)
    expect(
      await reportReviewAction(
        null,
        form({ review_id: REVIEW, reason: 'hate_or_discrimination', note: 'slur' })
      )
    ).toEqual({ success: true })
    expect(insert).toHaveBeenCalledWith({
      queue_type: 'review_report',
      entity_id: REVIEW,
      entity_type: 'review',
      status: 'pending',
      priority: 3,
      submitted_by: 'reporter-1',
      details: {
        review_id: REVIEW,
        listing_id: 'listing-1',
        target: 'review',
        reported_user_id: 'reviewer-1',
        reason: 'hate_or_discrimination',
        note: 'slur',
      },
    })
  })

  it('a reply report names the owner', async () => {
    const insert = reportService(publishedReview)
    await reportReviewAction(
      null,
      form({ review_id: REVIEW, target: 'reply', reason: 'harassment' })
    )
    expect(insert.mock.calls[0]![0]).toMatchObject({
      details: { target: 'reply', reported_user_id: 'owner-1' },
    })
  })

  it('refuses your own post, a hidden review, a missing reply and the rate limit', async () => {
    h.user = { id: 'reviewer-1' }
    let insert = reportService(publishedReview)
    expect(
      await reportReviewAction(null, form({ review_id: REVIEW, reason: 'spam' }))
    ).toHaveProperty('error')
    h.user = { id: 'reporter-1' }
    insert = reportService({ ...publishedReview, status: 'removed' })
    expect(
      await reportReviewAction(null, form({ review_id: REVIEW, reason: 'spam' }))
    ).toHaveProperty('error')
    insert = reportService({ ...publishedReview, owner_response: null })
    expect(
      await reportReviewAction(null, form({ review_id: REVIEW, target: 'reply', reason: 'spam' }))
    ).toHaveProperty('error')
    h.rateLimit.mockResolvedValueOnce(false)
    expect(
      await reportReviewAction(null, form({ review_id: REVIEW, reason: 'spam' }))
    ).toHaveProperty('error')
    expect(insert).not.toHaveBeenCalled()
  })
})

// ── Single-post removal ──────────────────────────────────────────────────────

function removalService(
  review: Record<string, unknown> | null,
  updated: unknown[] = [{ id: REVIEW }]
) {
  const updates: Array<Record<string, unknown>> = []
  const queueUpdate = vi.fn()
  const from = vi.fn((table: string) => {
    if (table === 'moderation_queue')
      return {
        update: (v: Record<string, unknown>) => {
          queueUpdate(v)
          return { eq: () => ({ in: async () => ({ error: null }) }) }
        },
      }
    return {
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: review }) }) }),
      update: (v: Record<string, unknown>) => {
        updates.push(v)
        const chain = {
          eq: () => chain,
          select: async () => ({ data: updated, error: null }),
          then: (res: (x: { error: null }) => unknown) => res({ error: null }),
        }
        return chain
      },
    }
  })
  h.service = { from }
  return { updates, queueUpdate }
}

const reviewRow = {
  id: REVIEW,
  status: 'published',
  owner_response: 'Not welcome here.',
  owner_responded_at: '2026-11-30T00:00:00Z',
  listings: { slug: 'shop', entity_type: 'business', cities: { slug: 'atlanta' } },
}

describe('removeReviewAction / removeOwnerReplyAction', () => {
  it('removes a live review with a note and resolves the report', async () => {
    const { updates, queueUpdate } = removalService(reviewRow)
    expect(
      await removeReviewAction(
        null,
        form({ review_id: REVIEW, note: 'Hate speech', queue_id: QUEUE })
      )
    ).toEqual({
      success: true,
    })
    expect(updates[0]).toMatchObject({
      status: 'removed',
      reviewed_by: ADMIN,
      rejection_reason: 'Hate speech',
    })
    expect(queueUpdate).toHaveBeenCalledWith(expect.objectContaining({ status: 'resolved' }))
    expect(h.writeAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'remove_review' })
    )
  })

  it('only a live review, and only with a note', async () => {
    removalService({ ...reviewRow, status: 'pending_approval' })
    expect(await removeReviewAction(null, form({ review_id: REVIEW, note: 'x' }))).toHaveProperty(
      'error'
    )
    removalService(reviewRow)
    expect(await removeReviewAction(null, form({ review_id: REVIEW, note: ' ' }))).toHaveProperty(
      'error'
    )
  })

  it('keeps the removed reply text in the audit row', async () => {
    const { updates } = removalService(reviewRow)
    expect(await removeOwnerReplyAction(null, form({ review_id: REVIEW, note: 'Slur' }))).toEqual({
      success: true,
    })
    expect(updates[0]).toEqual({ owner_response: null, owner_responded_at: null })
    expect(h.writeAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'remove_owner_reply',
        beforeState: expect.objectContaining({ owner_response: 'Not welcome here.' }),
      })
    )
  })

  it('refuses non-admins', async () => {
    h.getAdminSession.mockResolvedValue(null)
    removalService(reviewRow)
    expect(await removeReviewAction(null, form({ review_id: REVIEW, note: 'x' }))).toHaveProperty(
      'error'
    )
    expect(
      await removeOwnerReplyAction(null, form({ review_id: REVIEW, note: 'x' }))
    ).toHaveProperty('error')
  })
})

// ── Emails ───────────────────────────────────────────────────────────────────

describe('standing emails', () => {
  const restricted = renderToStaticMarkup(
    AccountRestrictedEmail({
      reasonPlain: STANDING_REASON_PLAIN.against_mission,
      appealBy: 'December 15, 2026',
    })
  )
  const banned = renderToStaticMarkup(
    AccountBannedEmail({
      reasonPlain: STANDING_REASON_PLAIN.hate_or_discrimination,
      appealBy: 'December 15, 2026',
      planEnded: false,
    })
  )
  const lifted = renderToStaticMarkup(AccountStandingLiftedEmail({ was: 'restricted' }))

  it('give the reason in plain words, the appeal date and the guidelines link', () => {
    expect(restricted).toContain('uplifting Black-owned businesses')
    expect(restricted).toContain('December 15, 2026')
    expect(banned).toContain('racist or discriminatory')
    for (const html of [restricted, banned, lifted]) {
      expect(html).toContain('https://theblacqlist.com/guidelines')
      expect(html).toContain('The BLACQList')
      expect(html).not.toContain('—')
    }
  })

  it('only mention the plan when one ended', () => {
    expect(banned).not.toContain('no refund')
  })

  it('use Title Case subjects that name The BLACQList', () => {
    for (const s of [
      ACCOUNT_RESTRICTED_SUBJECT,
      ACCOUNT_BANNED_SUBJECT,
      ACCOUNT_STANDING_LIFTED_SUBJECT,
    ]) {
      expect(s).toContain('The BLACQList')
      expect(s).not.toContain('—')
    }
  })
})

// ── Out of Discover ──────────────────────────────────────────────────────────

describe("a restricted owner's pages leave Discover, search and the map", () => {
  const HELD = ".eq('discover_hold', false)"
  const where: Array<[string, number]> = [
    ['lib/services/search.ts', 2],
    ['lib/listings/query.ts', 1],
    ['lib/listings/facets.ts', 1],
    ['app/api/map/listings/route.ts', 1],
    ['app/api/listings/search/route.ts', 1],
    ['app/page.tsx', 3],
    ['lib/listings/jobs.ts', 3],
    ['lib/ai/cue/data.ts', 1],
  ]
  for (const [file, n] of where) {
    it(`${file} filters held pages`, () => {
      const src = readFileSync(path.resolve(process.cwd(), file), 'utf8')
      expect(src.split(HELD).length - 1).toBeGreaterThanOrEqual(n)
    })
  }

  it('sponsored placements skip a held page', () => {
    const src = readFileSync(path.resolve(process.cwd(), 'lib/listings/query.ts'), 'utf8')
    expect(src).toMatch(/discover_hold/)
  })
})

describe('found in the staging test pass', () => {
  const read = (file: string) => readFileSync(path.resolve(process.cwd(), file), 'utf8')

  it('a banned account is told it can’t sign in, not “something went wrong”', () => {
    const src = read('lib/actions/auth/signIn.ts')
    expect(src).toContain("error.code === 'user_banned'")
    expect(src).toContain('ACCOUNT_CANT_SIGN_IN_ERROR')
  })

  it('the admin sees the success line after the pressed form is swapped out', () => {
    const src = read('components/admin/AccountStandingActions.tsx')
    for (const a of [
      'restrictAccountAction',
      'banAccountAction',
      'liftStandingAction',
      'appealReceivedAction',
    ]) {
      expect(src).toContain(`action={withNotice(${a})}`)
    }
    expect(src).toMatch(/\{notice && \(\s*<p\s+role="status"/)
  })
})
