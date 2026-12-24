// =============================================================================
// Ticket 478: Add an Update
// =============================================================================
// A member can add one dated update under their own live review. The first
// review and its stars never change. The team checks each update; one that isn't
// published shows its reason and can be fixed and sent again. The owner can
// reply once to the update, separately from the first review.
// =============================================================================

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeDb, type Row } from './helpers/fakeDb'

const h = vi.hoisted(() => ({
  db: null as unknown,
  user: { id: 'member' } as { id: string } | null,
  admin: { user: { id: 'admin' } } as { user: { id: string } } | null,
  cantPost: null as string | null,
  allowed: true,
  audit: vi.fn(async (_: Record<string, unknown>) => {}),
  after: vi.fn(),
}))

vi.mock('server-only', () => ({}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('next/server', () => ({ after: h.after }))
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`to ${to}`)
  },
}))
vi.mock('@/lib/supabase/server', () => ({
  createServiceClient: () => h.db,
  createClient: async () => ({
    ...(h.db as object),
    auth: { getUser: async () => ({ data: { user: h.user } }) },
  }),
}))
vi.mock('@/lib/account/standing', () => ({ assertCanPost: async () => h.cantPost }))
vi.mock('@/lib/security/rate-limit', () => ({ checkRateLimit: async () => h.allowed }))
vi.mock('@/lib/admin/guard', () => ({
  getAdminSession: async () => h.admin,
  writeAuditLog: h.audit,
}))
vi.mock('@/lib/dashboard/guard', () => ({
  getOwnerSession: async () => (h.user ? { user: h.user } : null),
}))
vi.mock('@/lib/email/reviewNotices', () => ({ sendReviewUpdateEmail: vi.fn() }))

import { ReviewsView, type MemberReview } from '@/components/signed-in/member/ReviewsView'
import { moderateReviewUpdateAction } from '@/lib/actions/admin/moderateReviewUpdate'
import {
  removeReviewUpdateAction,
  removeUpdateReplyAction,
} from '@/lib/actions/admin/removeReviewContent'
import { submitReviewResponse } from '@/lib/actions/owner/submitReviewResponse'
import { addReviewUpdateAction } from '@/lib/actions/reviews/addReviewUpdate'
import { reportReviewAction } from '@/lib/actions/reviews/reportReview'
import { moveReviewUpdateBack } from '@/lib/admin/moveBack'
import { countReviewsAndUpdates, nextWaitingId, reviewQueuePage } from '@/lib/admin/reviewQueue'
import { publicReviewUpdates } from '@/lib/reviews/publicUpdates'
import { reportTarget } from '@/lib/reviews/reportTargets'
import { ownReviewForUpdate } from '@/lib/reviews/updates'
import {
  UPDATE_MAX_LENGTH,
  canWriteUpdate,
  cleanUpdateBody,
  updateBodyError,
  updateHeading,
} from '@/lib/reviews/updateRules'

const REVIEW = '44444444-4444-4444-8444-444444444444'
const UPDATE = '55555555-5555-4555-8555-555555555555'
const LISTING = '33333333-3333-4333-8333-333333333333'
const WORDS = 'They added outdoor seating, and the wait is much shorter now.'

type Fake = ReturnType<typeof fakeDb>

/** One live review by `member` on `owner`'s Starter page, and maybe an update. */
function setUp({ review, listing, update }: { review?: Row; listing?: Row; update?: Row } = {}): Fake {
  const place: Row = {
    id: LISTING,
    name: "Mama's Kitchen",
    slug: 'mamas-kitchen',
    entity_type: 'business',
    owner_user_id: 'owner',
    status: 'published',
    tier: 'starter',
    deleted_at: null,
    cities: { slug: 'atlanta' },
    ...listing,
  }
  const first: Row = {
    id: REVIEW,
    listing_id: LISTING,
    reviewer_user_id: 'member',
    rating: 4,
    title: 'Best Cornbread in Town',
    body: 'Worth the drive.',
    status: 'published',
    owner_response: null,
    created_at: '2026-09-02T12:00:00.000Z',
    reviewed_at: '2026-09-03T12:00:00.000Z',
    listings: place,
    ...review,
  }
  const db = fakeDb({
    listings: [place],
    reviews: [first],
    review_updates: update
      ? [
          {
            id: UPDATE,
            review_id: REVIEW,
            body: WORDS,
            status: 'intake',
            rejection_reason: null,
            owner_response: null,
            owner_responded_at: null,
            published_at: null,
            reviewed_at: null,
            created_at: '2026-12-20T12:00:00.000Z',
            reviews: first,
            ...update,
          },
        ]
      : [],
    moderation_queue: [],
    admin_audit_log: [],
  })
  h.db = db.client
  return db
}

const form = (fields: Record<string, string>) => {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  return fd
}

beforeEach(() => {
  h.user = { id: 'member' }
  h.admin = { user: { id: 'admin' } }
  h.cantPost = null
  h.allowed = true
  h.audit.mockClear()
  h.after.mockClear()
})

describe('the rules', () => {
  it('asks for words, up to 1,000 characters', () => {
    expect(updateBodyError(cleanUpdateBody('  \r\n '))).toBe('Write what changed.')
    expect(updateBodyError('a'.repeat(UPDATE_MAX_LENGTH))).toBeNull()
    expect(updateBodyError('a'.repeat(UPDATE_MAX_LENGTH + 1))).toContain('1,000')
  })

  it('one per live review, and again only when it was not published', () => {
    expect(canWriteUpdate('published', null)).toBe(true)
    expect(canWriteUpdate('published', { status: 'rejected' })).toBe(true)
    for (const status of ['intake', 'pending_approval', 'published', 'removed']) {
      expect(canWriteUpdate('published', { status })).toBe(false)
    }
    for (const status of ['intake', 'pending_approval', 'rejected', 'removed']) {
      expect(canWriteUpdate(status, null)).toBe(false)
    }
  })

  it('heads the update with a first name only', () => {
    expect(updateHeading('Jasmine R.')).toBe('Update from Jasmine')
    expect(updateHeading('Jasmine')).toBe('Update from Jasmine')
    expect(updateHeading(null)).toBe('Update from the Reviewer')
  })
})

describe('sending one', () => {
  const send = (body = WORDS) => addReviewUpdateAction(null, form({ review_id: REVIEW, body }))

  it('saves it for the team to check, and leaves the first review alone', async () => {
    const db = setUp()
    const before = { ...db.row('reviews', REVIEW) }
    await expect(send(`  ${WORDS}\r\nSecond line. `)).rejects.toThrow('to /account/reviews?sent=update')
    expect(db.rows('review_updates')).toEqual([
      expect.objectContaining({ review_id: REVIEW, status: 'intake', body: `${WORDS}\nSecond line.` }),
    ])
    expect(db.row('reviews', REVIEW)).toEqual(before)
  })

  it('sends a turned-down one again, with a new date and no old reason', async () => {
    const db = setUp({ update: { status: 'rejected', rejection_reason: 'Names a person', reviewed_at: '2026-12-21T12:00:00.000Z' } })
    await expect(send('Fixed words.')).rejects.toThrow('sent=update')
    const row = db.row('review_updates', UPDATE)
    expect(row).toMatchObject({ status: 'intake', body: 'Fixed words.', rejection_reason: null, reviewed_at: null })
    expect(Date.parse(row.created_at as string)).toBeGreaterThan(Date.parse('2026-12-20T12:00:00.000Z'))
    expect(db.rows('review_updates')).toHaveLength(1)
  })

  it.each(['intake', 'published', 'removed'])('refuses a second one while the first is %s', async (status) => {
    const db = setUp({ update: { status } })
    expect(await send('Another.')).toEqual({ error: 'You already added an update to this review.' })
    expect(db.row('review_updates', UPDATE)).toMatchObject({ status, body: WORDS })
  })

  it.each([
    ['someone else’s review', { review: { reviewer_user_id: 'other' } }, 'find that review'],
    ['a review still being checked', { review: { status: 'intake' } }, 'once your first review is live'],
    ['a page that is down', { listing: { status: 'draft' } }, 'right now'],
    ['a deleted page', { listing: { deleted_at: '2026-12-01T00:00:00Z' } }, 'right now'],
    ['a place they now own', { listing: { owner_user_id: 'member' } }, 'your own business'],
  ])('refuses %s', async (_name, over, message) => {
    const db = setUp(over)
    expect((await send())?.error).toContain(message)
    expect(db.rows('review_updates')).toHaveLength(0)
  })

  it('refuses signed out, restricted, too many, empty and too long', async () => {
    const db = setUp()
    expect(await send(' ')).toMatchObject({ field: 'body' })
    expect(await send('a'.repeat(1001))).toMatchObject({ field: 'body' })
    h.allowed = false
    expect((await send())?.error).toContain('last hour')
    h.cantPost = 'Your account is restricted.'
    expect((await send())?.error).toBe('Your account is restricted.')
    h.user = null
    expect((await send())?.error).toContain('Sign in')
    expect(db.rows('review_updates')).toHaveLength(0)
  })

  it('offers it on the page only while it can be written, and never on a failed read', async () => {
    const own = { id: REVIEW, status: 'published', rating: 4, created_at: '2026-09-02T12:00:00.000Z' }
    setUp()
    expect(await ownReviewForUpdate(own)).toMatchObject({ id: REVIEW, rating: 4 })
    expect(await ownReviewForUpdate({ ...own, status: 'intake' })).toBeNull()
    setUp({ update: { status: 'intake' } })
    expect(await ownReviewForUpdate(own)).toBeNull()
    setUp().breakOn('review_updates.select')
    expect(await ownReviewForUpdate(own)).toBeNull()
  })
})

describe('My Reviews', () => {
  const review = (o: Partial<MemberReview>): MemberReview => ({
    id: REVIEW,
    rating: 4,
    title: null,
    body: 'Worth the drive.',
    status: 'published',
    rejectionReason: null,
    createdAt: '2026-09-02T12:00:00Z',
    ownerReplied: false,
    listingName: "Mama's Kitchen",
    listingUrl: '/atlanta/business/mamas-kitchen',
    ...o,
  })
  const update = (o: object) => ({
    body: WORDS,
    status: 'intake',
    rejectionReason: null,
    createdAt: '2026-12-20T12:00:00Z',
    ownerReplied: false,
    ...o,
  })
  const text = (r: MemberReview, sent = false) =>
    renderToStaticMarkup(createElement(ReviewsView, { reviews: [r], show: 'all', sent }))
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')

  it('has the button only when one can be written', () => {
    expect(text(review({ canUpdate: true }))).toContain('Add an Update')
    expect(text(review({ canUpdate: false }))).not.toContain('Add an Update')
  })

  it('shows one being checked with no way to send another', () => {
    const t = text(review({ update: update({}) }), true)
    expect(t).toContain('Update Sent')
    expect(t).toContain('Your Update Being Checked')
    expect(t).toContain('Being Checked 1')
    expect(t).not.toContain('Fix and Send Again')
  })

  it('shows why one was not published, and lets them fix it', () => {
    const t = text(review({ canUpdate: true, update: update({ status: 'rejected', rejectionReason: 'Names a person' }) }))
    expect(t).toContain('Not Published')
    expect(t).toContain('Why: Names a person')
    expect(t).toContain('Fix and Send Again')
  })

  it('counts a reply to the update as Owner Replied', () => {
    const t = text(review({ update: update({ status: 'published', ownerReplied: true }) }))
    expect(t).toContain('Owner Replied 1')
  })
})

describe('on the public page', () => {
  it('reads only published updates', async () => {
    const live = setUp({ update: { status: 'published' } })
    expect((await publicReviewUpdates(live.client, [REVIEW])).get(REVIEW)?.body).toBe(WORDS)
    const waiting = setUp({ update: { status: 'intake' } })
    expect((await publicReviewUpdates(waiting.client, [REVIEW])).size).toBe(0)
  })
})

describe('the owner’s reply', () => {
  const reply = (fields: Record<string, string> = {}) =>
    submitReviewResponse(
      {},
      form({ review_id: REVIEW, update_id: UPDATE, listing_id: LISTING, response: 'Thank you!', ...fields })
    )
  beforeEach(() => {
    h.user = { id: 'owner' }
  })

  it('goes on the update, not the first review', async () => {
    const db = setUp({ update: { status: 'published' } })
    expect(await reply()).toEqual({ success: true })
    expect(db.row('review_updates', UPDATE).owner_response).toBe('Thank you!')
    expect(db.row('reviews', REVIEW).owner_response).toBeNull()
  })

  it('is one reply, on a live update, on a plan with replies, by the owner', async () => {
    let db = setUp({ update: { status: 'published', owner_response: 'First reply' } })
    expect((await reply()).error).toContain('can’t reply')
    expect(db.row('review_updates', UPDATE).owner_response).toBe('First reply')

    db = setUp({ update: { status: 'intake' } })
    expect((await reply()).error).toContain('can’t reply')
    db = setUp({ update: { status: 'published' }, listing: { tier: 'free' } })
    expect((await reply()).error).toContain('Starter')
    db = setUp({ update: { status: 'published' } })
    h.user = { id: 'someone-else' }
    expect((await reply()).error).toContain('don\'t own it')
    expect(db.row('review_updates', UPDATE).owner_response).toBeNull()
  })
})

describe('the team’s decision', () => {
  const decide = (decision: string, rejection_reason = '') =>
    moderateReviewUpdateAction(null, form({ update_id: UPDATE, decision, rejection_reason }))

  it('publishes it, and holds the owner’s email for Undo', async () => {
    const db = setUp({ update: {} })
    expect(await decide('published')).toEqual({ success: true })
    const row = db.row('review_updates', UPDATE)
    expect(row).toMatchObject({ status: 'published', reviewed_by: 'admin' })
    expect(row.published_at).toBe(row.reviewed_at)
    expect(h.after).toHaveBeenCalledTimes(1)
    expect(h.audit).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'moderate_review_update', beforeState: { status: 'intake' } })
    )
  })

  it('needs a reason to turn it down, and emails nobody', async () => {
    const db = setUp({ update: {} })
    expect(await decide('rejected', '  ')).toHaveProperty('error')
    expect(db.row('review_updates', UPDATE).status).toBe('intake')
    expect(await decide('rejected', 'Names a person')).toEqual({ success: true })
    expect(db.row('review_updates', UPDATE)).toMatchObject({ status: 'rejected', rejection_reason: 'Names a person' })
    expect(h.after).not.toHaveBeenCalled()
  })

  it('can’t publish under a review that isn’t live, or decide twice, or without an admin', async () => {
    let db = setUp({ update: {}, review: { status: 'rejected' } })
    expect(await decide('published')).toHaveProperty('error')
    expect(db.row('review_updates', UPDATE).status).toBe('intake')
    db = setUp({ update: { status: 'published' } })
    expect(await decide('rejected', 'Late')).toHaveProperty('error')
    expect(db.row('review_updates', UPDATE).status).toBe('published')
    db = setUp({ update: {} })
    h.admin = null
    expect(await decide('published')).toHaveProperty('error')
    expect(db.row('review_updates', UPDATE).status).toBe('intake')
  })

  it('goes back to waiting on Undo', async () => {
    const db = setUp({ update: { status: 'rejected', rejection_reason: 'Oops', reviewed_by: 'admin' } })
    expect(await moveReviewUpdateBack(db.client, UPDATE, 'published')).toHaveProperty('error')
    expect(await moveReviewUpdateBack(db.client, UPDATE, 'rejected')).toEqual({ ok: true, listingId: LISTING })
    expect(db.row('review_updates', UPDATE)).toMatchObject({ status: 'intake', rejection_reason: null, reviewed_by: null })
  })

  it('takes a live update down, keeping the note out of the member’s view', async () => {
    const db = setUp({ update: { status: 'published' } })
    expect(await removeReviewUpdateAction(null, form({ review_id: REVIEW, note: 'Reported twice' }))).toEqual({
      success: true,
    })
    expect(db.row('review_updates', UPDATE)).toMatchObject({ status: 'removed', rejection_reason: null })
    expect(db.row('reviews', REVIEW).status).toBe('published')
    expect(JSON.stringify(h.audit.mock.calls)).toContain('Reported twice')
  })

  it('takes the reply to an update down and leaves the update', async () => {
    const db = setUp({ update: { status: 'published', owner_response: 'Rude' }, review: { owner_response: 'Kind' } })
    expect(await removeUpdateReplyAction(null, form({ review_id: REVIEW, note: 'Rude reply' }))).toEqual({ success: true })
    expect(db.row('review_updates', UPDATE)).toMatchObject({ status: 'published', owner_response: null })
    expect(db.row('reviews', REVIEW).owner_response).toBe('Kind')
  })
})

describe('the admin queue', () => {
  const NEW_REVIEW: Row = {
    id: 'new-review',
    status: 'intake',
    rating: 5,
    title: null,
    body: null,
    created_at: '2026-12-21T12:00:00.000Z',
    reviewed_at: null,
    reviewer_user_id: 'x',
    listings: { name: 'Rock Steady' },
  }

  it('lists reviews and updates together, oldest first', async () => {
    const db = setUp({ update: {} })
    db.rows('reviews').push(NEW_REVIEW)
    const { rows, total } = await reviewQueuePage(db.client, 'intake', 0, 20)
    expect(total).toBe(2)
    expect(rows.map((r) => [r.isUpdate, r.place, r.words])).toEqual([
      [true, "Mama's Kitchen", WORDS],
      [false, 'Rock Steady', 'Stars only'],
    ])
    expect(rows[0]!.href).toBe(`/admin/reviews/updates/${UPDATE}`)
    expect((await countReviewsAndUpdates(db.client, 'intake')).count).toBe(2)
    const second = await reviewQueuePage(db.client, 'intake', 1, 1)
    expect(second.rows.map((r) => r.id)).toEqual(['new-review'])
    expect(await nextWaitingId(db.client, UPDATE, '2026-12-20T12:00:00.000Z')).toBe('new-review')
  })

  it('leaves out an update while its first review isn’t live', async () => {
    const db = setUp({ update: {}, review: { status: 'rejected' } })
    expect(await reviewQueuePage(db.client, 'intake', 0, 20)).toEqual({ rows: [], total: 0 })
    expect((await countReviewsAndUpdates(db.client, 'intake')).count).toBe(0)
  })

  it('still lists reviews where the updates table isn’t there yet', async () => {
    const db = setUp()
    db.rows('reviews').push(NEW_REVIEW)
    db.breakOn('review_updates.select')
    expect((await reviewQueuePage(db.client, 'intake', 0, 20)).total).toBe(1)
    expect((await countReviewsAndUpdates(db.client, 'intake')).count).toBe(1)
  })
})

describe('reporting', () => {
  const report = (target: string) =>
    reportReviewAction(null, form({ review_id: REVIEW, target, reason: 'spam', note: '' }))

  it('an unknown target is a report on the review', () => {
    expect(reportTarget('nonsense')).toBe('review')
    expect(reportTarget('update_reply')).toBe('update_reply')
  })

  it('names the update and who wrote it', async () => {
    const db = setUp({ update: { status: 'published', owner_response: 'Hi' } })
    h.user = { id: 'visitor' }
    expect(await report('update')).toEqual({ success: true })
    expect(await report('update_reply')).toEqual({ success: true })
    expect(db.rows('moderation_queue').map((q) => q.details)).toEqual([
      expect.objectContaining({ target: 'update', update_id: UPDATE, reported_user_id: 'member' }),
      expect.objectContaining({ target: 'update_reply', update_id: UPDATE, reported_user_id: 'owner' }),
    ])
  })

  it('refuses one that isn’t live, a missing reply, and your own words', async () => {
    setUp({ update: { status: 'intake' } })
    h.user = { id: 'visitor' }
    expect(await report('update')).toEqual({ error: 'Update not found.' })
    setUp({ update: { status: 'published' } })
    expect(await report('update_reply')).toEqual({ error: 'Reply not found.' })
    h.user = { id: 'member' }
    expect(await report('update')).toEqual({ error: "You can't report your own post." })
  })
})
