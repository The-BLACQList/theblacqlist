// Ticket 377: the New Review email to page owners. Founder D3 2026-12-16:
// live now, always on, no switch. It goes when an admin publishes a review
// (the moment it shows on the page), once per review.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from '@react-email/components'
import type { ReactElement } from 'react'

const h = vi.hoisted(() => {
  type Row = Record<string, unknown> | null
  const state = {
    review: null as Row,
    profile: null as Row,
    ownerEmail: 'owner@example.com' as string | null,
    updates: [] as { table: string; data: unknown }[],
  }

  function builder(table: string) {
    const b: Record<string, unknown> = {}
    for (const m of ['select', 'eq', 'is', 'in']) b[m] = () => b
    b.update = (data: unknown) => {
      state.updates.push({ table, data })
      return b
    }
    b.maybeSingle = async () => ({
      data: table === 'reviews' ? state.review : table === 'profiles' ? state.profile : null,
      error: null,
    })
    b.then = (resolve: (v: { error: null }) => unknown) => Promise.resolve({ error: null }).then(resolve)
    return b
  }

  const client = {
    from: vi.fn((table: string) => builder(table)),
    auth: {
      admin: {
        getUserById: vi.fn(async () => ({
          data: { user: state.ownerEmail ? { email: state.ownerEmail } : null },
        })),
      },
    },
  }

  return {
    state,
    client,
    sendEmail: vi.fn(async (_: { to: string; subject: string; react: ReactElement }) => ({ ok: true })),
    standingFor: vi.fn(async (): Promise<string | null> => null),
    after: vi.fn(),
    sendNewReviewEmail: vi.fn(async () => {}),
  }
})

vi.mock('@/lib/email/resend', () => ({ sendEmail: h.sendEmail }))
vi.mock('@/lib/account/standing', () => ({ standingFor: h.standingFor }))

import { sendNewReviewEmail } from '@/lib/email/reviewNotices'
import { NewReviewEmail } from '@/lib/email/templates/new-review'
import {
  REPLY_TO_REVIEWS_LINE,
  REPLY_WITH_STARTER_LINE,
  REVIEW_EXCERPT_MAX,
  UNKNOWN_REVIEWER,
  newReviewSubject,
  publishSendsEmail,
  reviewExcerpt,
  reviewerShortName,
  shouldEmailOwner,
  starLine,
} from '@/lib/email/newReviewCopy'
import { UNDO_EMAIL_DELAY_MS } from '@/lib/admin/undoEmail'

const OWNER = '11111111-1111-4111-8111-111111111111'
const REVIEWER = '22222222-2222-4222-8222-222222222222'
const LISTING = '33333333-3333-4333-8333-333333333333'
const REVIEW = '44444444-4444-4444-8444-444444444444'
const REVIEWER_EMAIL = 'jasmine.reviewer@example.com'

type Client = Parameters<typeof sendNewReviewEmail>[0]
const client = h.client as unknown as Client

function reviewRow(overrides: Record<string, unknown> = {}, listing: Record<string, unknown> = {}) {
  return {
    id: REVIEW,
    rating: 4,
    title: 'Best Cornbread in Town',
    body: 'Warm, friendly and the cornbread was perfect.',
    status: 'published',
    reviewer_user_id: REVIEWER,
    listings: {
      id: LISTING,
      name: "Mama's Kitchen",
      slug: 'mamas-kitchen',
      entity_type: 'business',
      owner_user_id: OWNER,
      tier: 'free',
      deleted_at: null,
      cities: { slug: 'atlanta' },
      ...listing,
    },
    ...overrides,
  }
}

async function sentHtml(): Promise<string> {
  const call = h.sendEmail.mock.calls[0]?.[0]
  if (!call) throw new Error('no email sent')
  return render(call.react)
}

beforeEach(() => {
  vi.clearAllMocks()
  h.state.review = reviewRow()
  h.state.profile = { display_name: 'Jasmine Reed' }
  h.state.ownerEmail = 'owner@example.com'
  h.state.updates = []
  h.standingFor.mockResolvedValue(null)
})

describe('when the email fires', () => {
  it('only when a review first goes live', () => {
    expect(publishSendsEmail('published', 'intake')).toBe(true)
    expect(publishSendsEmail('published', 'pending')).toBe(true)
    expect(publishSendsEmail('rejected', 'intake')).toBe(false)
    expect(publishSendsEmail('published', 'published')).toBe(false)
  })

  it('only to a claimed page whose owner did not write the review', () => {
    expect(shouldEmailOwner(OWNER, REVIEWER)).toBe(true)
    expect(shouldEmailOwner(null, REVIEWER)).toBe(false)
    expect(shouldEmailOwner(OWNER, OWNER)).toBe(false)
  })
})

describe('sendNewReviewEmail', () => {
  it('emails the owner for a live review on their claimed page', async () => {
    await sendNewReviewEmail(client, { reviewId: REVIEW })
    expect(h.sendEmail).toHaveBeenCalledTimes(1)
    const call = h.sendEmail.mock.calls[0]![0]
    expect(call.to).toBe('owner@example.com')
    expect(call.subject).toBe("New Review for Mama's Kitchen")
    expect(h.client.auth.admin.getUserById).toHaveBeenCalledWith(OWNER)

    const html = await sentHtml()
    expect(html).toContain('Has a New Review')
    expect(html).toContain('Jasmine R.')
    expect(html).toContain('rated it 4 out of 5')
    expect(html).toContain(starLine(4))
    expect(html).toContain('the cornbread was perfect')
    expect(html).toContain('Read the Review')
    expect(html).toContain('href="https://theblacqlist.com/atlanta/business/mamas-kitchen#reviews-heading"')
    expect(html).toContain('The BLACQList')
  })

  it('skips an unclaimed page', async () => {
    h.state.review = reviewRow({}, { owner_user_id: null })
    await sendNewReviewEmail(client, { reviewId: REVIEW })
    expect(h.sendEmail).not.toHaveBeenCalled()
  })

  it('skips a review the owner wrote', async () => {
    h.state.review = reviewRow({ reviewer_user_id: OWNER })
    await sendNewReviewEmail(client, { reviewId: REVIEW })
    expect(h.sendEmail).not.toHaveBeenCalled()
  })

  it.each(['rejected', 'intake', 'removed'])('skips a %s review', async (status) => {
    h.state.review = reviewRow({ status })
    await sendNewReviewEmail(client, { reviewId: REVIEW })
    expect(h.sendEmail).not.toHaveBeenCalled()
  })

  it('skips a deleted page', async () => {
    h.state.review = reviewRow({}, { deleted_at: '2026-12-01T00:00:00Z' })
    await sendNewReviewEmail(client, { reviewId: REVIEW })
    expect(h.sendEmail).not.toHaveBeenCalled()
  })

  it.each(['banned', 'restricted'])('skips a %s owner', async (status) => {
    h.standingFor.mockResolvedValue(status)
    await sendNewReviewEmail(client, { reviewId: REVIEW })
    expect(h.sendEmail).not.toHaveBeenCalled()
  })

  it('skips when the owner has no email', async () => {
    h.state.ownerEmail = null
    await sendNewReviewEmail(client, { reviewId: REVIEW })
    expect(h.sendEmail).not.toHaveBeenCalled()
  })

  it('never rejects, and logs only the review id', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    h.standingFor.mockRejectedValue(new Error('account_standing read failed'))
    await expect(sendNewReviewEmail(client, { reviewId: REVIEW })).resolves.toBeUndefined()
    expect(h.sendEmail).not.toHaveBeenCalled()
    expect(log).toHaveBeenCalledWith(`[review-email] new-review email failed for review ${REVIEW}`)
    log.mockRestore()
  })

  it('never puts the reviewer email in the email', async () => {
    h.state.profile = { display_name: REVIEWER_EMAIL }
    await sendNewReviewEmail(client, { reviewId: REVIEW })
    const html = await sentHtml()
    expect(html).not.toContain(REVIEWER_EMAIL)
    expect(html).not.toContain('jasmine.reviewer')
    expect(html).toContain(UNKNOWN_REVIEWER)
  })

  it('Free owners get the Starter line and an upgrade link for this page', async () => {
    await sendNewReviewEmail(client, { reviewId: REVIEW })
    const html = await sentHtml()
    expect(html).toContain(REPLY_WITH_STARTER_LINE)
    expect(html).toContain(`href="https://theblacqlist.com/dashboard/upgrade?page=${LISTING}"`)
    expect(html).not.toContain('Reply to Reviews')
  })

  it.each(['starter', 'growth', 'premium'])('%s owners get the Reply to Reviews line', async (tier) => {
    h.state.review = reviewRow({}, { tier })
    await sendNewReviewEmail(client, { reviewId: REVIEW })
    const html = await sentHtml()
    expect(html).toContain('Reply to Reviews')
    expect(html).not.toContain(REPLY_WITH_STARTER_LINE)
    expect(html).not.toContain('/dashboard/upgrade')
  })
})

describe('the excerpt', () => {
  it('keeps short text as it is, whitespace folded', () => {
    expect(reviewExcerpt('  Great   food.\n\nKind staff. ')).toBe('Great food. Kind staff.')
    expect(reviewExcerpt('')).toBeNull()
    expect(reviewExcerpt(null)).toBeNull()
  })

  it(`never runs past ${REVIEW_EXCERPT_MAX} characters`, () => {
    const long = 'The greens were simmered low and slow with smoked turkey. '.repeat(10)
    const out = reviewExcerpt(long)!
    expect(Array.from(out).length).toBeLessThanOrEqual(REVIEW_EXCERPT_MAX)
    expect(out.endsWith('…')).toBe(true)
    expect(out).not.toMatch(/\s…$/)
  })

  it('caps text with no spaces too', () => {
    const out = reviewExcerpt('a'.repeat(500))!
    expect(Array.from(out).length).toBe(REVIEW_EXCERPT_MAX)
  })

  it('the sent email carries the capped excerpt, not the full body', async () => {
    const body = `${'Lovely spot. '.repeat(30)}ENDMARKER`
    h.state.review = reviewRow({ body })
    await sendNewReviewEmail(client, { reviewId: REVIEW })
    const html = await sentHtml()
    expect(html).not.toContain('ENDMARKER')
    expect(html).toContain('…')
  })
})

describe('copy', () => {
  it('subject and heading are Title Case and say The BLACQList, never bare BLACQList', async () => {
    expect(newReviewSubject('Sweet Auburn Bread')).toBe('New Review for Sweet Auburn Bread')
    const html = await render(
      NewReviewEmail({
        listingName: 'Sweet Auburn Bread',
        reviewer: 'Jasmine R.',
        rating: 5,
        title: null,
        excerpt: 'So good.',
        reviewUrl: 'https://theblacqlist.com/x#reviews-heading',
        canReply: true,
        upgradeUrl: 'https://theblacqlist.com/dashboard/upgrade?page=x',
      })
    )
    expect(html).toContain('Sweet Auburn Bread Has a New Review')
    expect(html).toContain(REPLY_TO_REVIEWS_LINE.replace(/'/g, '&#x27;').slice(0, 40))
    const text = html.replace(/<[^>]+>/g, ' ')
    expect(text).not.toMatch(/(?<!The )BLACQList/)
  })

  it('reviewer names are first name and last initial', () => {
    expect(reviewerShortName('Jasmine Reed')).toBe('Jasmine R.')
    expect(reviewerShortName('Jasmine')).toBe('Jasmine')
    expect(reviewerShortName(null)).toBe(UNKNOWN_REVIEWER)
    expect(reviewerShortName(REVIEWER_EMAIL)).toBe(UNKNOWN_REVIEWER)
  })

  it('stars stay within 1–5', () => {
    expect(starLine(4)).toBe('★★★★☆')
    expect(starLine(9)).toBe('★★★★★')
    expect(starLine(0)).toBe('★☆☆☆☆')
  })
})

describe('moderateReviewAction sends it after the publish', () => {
  async function moderate(decision: 'published' | 'rejected', previousStatus: string) {
    vi.resetModules()
    vi.doMock('next/server', () => ({ after: h.after }))
    vi.doMock('next/cache', () => ({ revalidatePath: vi.fn() }))
    vi.doMock('@/lib/supabase/server', () => ({ createServiceClient: () => h.client }))
    vi.doMock('@/lib/admin/guard', () => ({
      getAdminSession: async () => ({ user: { id: 'admin-1' } }),
      writeAuditLog: vi.fn(async () => {}),
    }))
    vi.doMock('@/lib/services/trust/certification', () => ({
      maybePromoteToCertified: async () => ({ promoted: false }),
    }))
    vi.doMock('@/lib/email/reviewNotices', () => ({ sendNewReviewEmail: h.sendNewReviewEmail }))
    h.state.review = {
      id: REVIEW,
      status: previousStatus,
      listing_id: LISTING,
      listings: { slug: 'mamas-kitchen', entity_type: 'business', cities: { slug: 'atlanta' } },
    }
    const { moderateReviewAction } = await import('@/lib/actions/admin/moderateReview')
    const fd = new FormData()
    fd.set('review_id', REVIEW)
    fd.set('decision', decision)
    return moderateReviewAction(null, fd)
  }

  it('publishing an intake review schedules one email for that review', async () => {
    const result = await moderate('published', 'intake')
    expect(result).toEqual({ success: true, reviewId: REVIEW, decision: 'published' })
    expect(h.after).toHaveBeenCalledTimes(1)
    // The send runs after the response, not inside the action.
    expect(h.sendNewReviewEmail).not.toHaveBeenCalled()
    // It waits for Undo (428), then goes because the publish still stands.
    const write = h.state.updates.find((u) => u.table === 'reviews')!.data as Record<string, unknown>
    h.state.review = { ...h.state.review, status: 'published', reviewed_at: write.reviewed_at }
    vi.useFakeTimers()
    try {
      const held = (h.after.mock.calls[0]![0] as () => Promise<void>)()
      expect(h.sendNewReviewEmail).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(UNDO_EMAIL_DELAY_MS)
      await held
    } finally {
      vi.useRealTimers()
    }
    expect(h.sendNewReviewEmail).toHaveBeenCalledTimes(1)
    expect(h.sendNewReviewEmail).toHaveBeenCalledWith(h.client, { reviewId: REVIEW })
  })

  it('rejecting sends nothing', async () => {
    await moderate('rejected', 'intake')
    expect(h.after).not.toHaveBeenCalled()
  })

  it('publishing an already-live review again sends nothing', async () => {
    await moderate('published', 'published')
    expect(h.after).not.toHaveBeenCalled()
  })

  it('creating a review sends nothing: it is held for review first', async () => {
    const { readFileSync } = await import('node:fs')
    const src = readFileSync('lib/actions/reviews/createReview.ts', 'utf8')
    expect(src).not.toContain('sendNewReviewEmail')
    expect(src).toMatch(/status: 'intake'/)
  })
})
