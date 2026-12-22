// =============================================================================
// Undo and Move Back to Pending (ticket 428)
// =============================================================================
// A decision taken back must leave nothing behind: the owner, the badge, the
// money totals, the photos and the queue all go back to what they were, the
// email about it never leaves, and nobody can take back a decision that has
// changed since.
// =============================================================================

import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

import { moveClaimBack, moveReviewBack } from '@/lib/admin/moveBack'
import { emailHasLeft, sameInstant, sendUnlessUndone } from '@/lib/admin/undoEmail'
import { approvePendingReceipt, rejectPendingReceipt } from '@/lib/spend/applyReceiptReview'
import { reverseReceiptReview } from '@/lib/spend/reverseReceiptReview'
import { fakeDb } from './helpers/fakeDb'

const AT = '2026-12-22T15:00:00.000Z'

function claimDb(over: { listing?: object; before?: object | null; plan?: string } = {}) {
  return fakeDb({
    claims: [
      {
        id: 'c1',
        listing_id: 'l1',
        claimant_user_id: 'u1',
        status: 'approved',
        reviewed_at: AT,
        reviewed_by: 'a1',
      },
    ],
    listings: [{ id: 'l1', trust_tier: 'claimed', owner_user_id: 'u1', ...over.listing }],
    user_roles: [{ id: 'r1', user_id: 'u1', role: 'owner', listing_id: 'l1' }],
    moderation_queue: [
      { id: 'q1', entity_id: 'c1', entity_type: 'claim', status: 'resolved', resolved_at: AT },
      {
        id: 'q0',
        entity_id: 'c1',
        entity_type: 'claim',
        status: 'resolved',
        resolved_at: '2026-01-01T00:00:00.000Z',
      },
    ],
    subscriptions: over.plan ? [{ id: 's1', listing_id: 'l1', status: over.plan }] : [],
    admin_audit_log:
      over.before === null
        ? []
        : [
            {
              id: 'log1',
              action: 'approve_claim',
              target_id: 'c1',
              created_at: AT,
              before_state: {
                claim_status: 'under_review',
                listing_trust_tier: 'unclaimed',
                listing_owner_user_id: null,
                ...over.before,
              },
            },
          ],
  })
}

describe('a claim goes back', () => {
  it('approved: the page, the badge, the owner role and the queue are as before', async () => {
    const db = claimDb()
    expect(await moveClaimBack(db.client, 'c1', 'approved')).toEqual({ ok: true })
    expect(db.row('claims', 'c1')).toMatchObject({ status: 'under_review', reviewed_at: null })
    expect(db.row('listings', 'l1')).toMatchObject({ owner_user_id: null, trust_tier: 'unclaimed' })
    expect(db.rows('user_roles')).toHaveLength(0)
    expect(db.row('moderation_queue', 'q1').status).toBe('pending')
    expect(db.row('moderation_queue', 'q0').status).toBe('resolved')
  })

  it('approved for someone who already had the page: they keep it', async () => {
    const db = claimDb({ before: { listing_owner_user_id: 'u1' }, plan: 'active' })
    expect((await moveClaimBack(db.client, 'c1', 'approved')).ok).toBe(true)
    expect(db.row('listings', 'l1').owner_user_id).toBe('u1')
    expect(db.rows('user_roles')).toHaveLength(1)
  })

  it.each([
    ['the page has a paid plan', { plan: 'active' }, /paid plan/],
    ['someone else has the page now', { listing: { owner_user_id: 'u2' } }, /different owner/],
    ['the badge changed since', { listing: { trust_tier: 'verified' } }, /badge changed/],
    ['nothing says how it was before', { before: null }, /no record/],
  ])('refuses and changes nothing when %s', async (_, over, line) => {
    const db = claimDb(over)
    const listing = { ...db.row('listings', 'l1') }
    const result = await moveClaimBack(db.client, 'c1', 'approved')
    expect(result).toEqual({ ok: false, error: expect.stringMatching(line) })
    expect(db.row('claims', 'c1').status).toBe('approved')
    expect(db.row('listings', 'l1')).toEqual(listing)
    expect(db.rows('user_roles')).toHaveLength(1)
  })

  it('gives the page back to the owner when the claim itself will not move', async () => {
    const db = claimDb()
    db.breakOn('claims.update')
    expect((await moveClaimBack(db.client, 'c1', 'approved')).ok).toBe(false)
    expect(db.row('listings', 'l1')).toMatchObject({ owner_user_id: 'u1', trust_tier: 'claimed' })
    expect(db.rows('user_roles')).toHaveLength(1)
  })

  it('refuses a claim that has moved on', async () => {
    const db = claimDb()
    const result = await moveClaimBack(db.client, 'c1', 'rejected')
    expect(result).toEqual({ ok: false, error: expect.stringMatching(/changed this one since/) })
  })
})

describe('a receipt goes back', () => {
  const RECEIPT = {
    id: 'r1',
    listing_id: 'l1',
    amount_cents: 6120,
    purchase_date: '2026-12-18',
    aggregate_opt_out: false,
  }
  const EARLIER = {
    id: 's0',
    receipt_upload_id: 'r0',
    listing_id: 'l1',
    amount_cents: 1000,
    aggregate_opt_out: false,
    created_at: '2026-08-13T21:27:40.741Z',
  }
  const start = (over: object = {}, spend: object[] = []) =>
    fakeDb({
      spend_events: spend.map((s) => ({ ...s })),
      receipt_uploads: [{ ...RECEIPT, ...over, status: 'pending_review' }],
      listings: [{ id: 'l1', city_id: 'atl', name: 'Rock Steady Atlanta' }],
      flow_nodes: [
        {
          id: 'n1',
          node_type: 'business',
          entity_id: 'l1',
          total_amount_cents: 1000,
          transaction_count: 1,
        },
      ],
    })
  const admin = { userId: 'a1', role: 'admin' as const, at: AT }

  it('approved: every total is what it was, and approving again counts it once', async () => {
    const db = start()
    await approvePendingReceipt(db.client, RECEIPT, admin)
    expect(db.rows('spend_events')).toHaveLength(1)
    expect(db.rows('flow_nodes')).toHaveLength(2)

    expect(await reverseReceiptReview(db.client, 'r1', 'approved')).toEqual({ ok: true })
    expect(db.row('receipt_uploads', 'r1')).toMatchObject({
      status: 'pending_review',
      reviewed_at: null,
      verified_by_role: null,
    })
    expect(db.rows('spend_events')).toHaveLength(0)
    expect(db.rows('flow_edges')).toHaveLength(0)
    expect(db.rows('flow_nodes')).toEqual([
      expect.objectContaining({ id: 'n1', total_amount_cents: 1000, transaction_count: 1 }),
    ])

    await approvePendingReceipt(db.client, RECEIPT, admin)
    expect(db.row('flow_nodes', 'n1')).toMatchObject({
      total_amount_cents: 7120,
      transaction_count: 2,
    })
  })

  it('the last purchase time goes back to the latest one still counted', async () => {
    const db = start({}, [EARLIER])
    await approvePendingReceipt(db.client, RECEIPT, admin)
    expect(db.row('flow_nodes', 'n1').last_transaction_at).not.toBe(EARLIER.created_at)
    await reverseReceiptReview(db.client, 'r1', 'approved')
    expect(db.row('flow_nodes', 'n1').last_transaction_at).toBe(EARLIER.created_at)
  })

  it('an opted-out purchase was never in the totals, so nothing comes off', async () => {
    const receipt = { ...RECEIPT, aggregate_opt_out: true }
    const db = start(receipt)
    await approvePendingReceipt(db.client, receipt, admin)
    await reverseReceiptReview(db.client, 'r1', 'approved')
    expect(db.row('flow_nodes', 'n1')).toMatchObject({
      total_amount_cents: 1000,
      transaction_count: 1,
    })
  })

  it('stays approved when the purchase will not come out', async () => {
    const db = start()
    await approvePendingReceipt(db.client, RECEIPT, admin)
    db.breakOn('spend_events.delete')
    expect(await reverseReceiptReview(db.client, 'r1', 'approved')).toEqual({
      ok: false,
      reason: 'failed',
    })
    expect(db.row('receipt_uploads', 'r1')).toMatchObject({ status: 'approved', reviewed_at: AT })
  })

  it('rejected: the reason goes, and a second press changes nothing', async () => {
    const db = start()
    await rejectPendingReceipt(db.client, 'r1', admin, 'Photo is hard to read')
    expect((await reverseReceiptReview(db.client, 'r1', 'rejected')).ok).toBe(true)
    expect(db.row('receipt_uploads', 'r1').rejection_reason).toBeNull()
    expect(await reverseReceiptReview(db.client, 'r1', 'rejected')).toEqual({
      ok: false,
      reason: 'moved_on',
    })
  })
})

describe('a review goes back', () => {
  const start = (certifiedAt: string | null) =>
    fakeDb({
      reviews: [
        { id: 'v1', listing_id: 'l1', status: 'published', reviewed_at: AT, published_at: AT },
      ],
      listings: [
        {
          id: 'l1',
          trust_tier: certifiedAt ? 'certified' : 'verified',
          certification_auto_granted_at: certifiedAt,
        },
      ],
      media_attachments: [
        { id: 'm1', entity_type: 'review', entity_id: 'v1', is_approved: true },
        { id: 'm2', entity_type: 'review', entity_id: 'v2', is_approved: true },
      ],
      moderation_queue: [
        { id: 'q1', entity_id: 'v1', queue_type: 'review', status: 'resolved', resolved_at: AT },
      ],
    })

  it('published: hidden again with its own photos, back in the queue', async () => {
    const db = start(null)
    expect((await moveReviewBack(db.client, 'v1', 'published')).ok).toBe(true)
    expect(db.row('reviews', 'v1')).toMatchObject({ status: 'intake', published_at: null })
    expect(db.row('media_attachments', 'm1').is_approved).toBe(false)
    expect(db.row('media_attachments', 'm2').is_approved).toBe(true)
    expect(db.row('moderation_queue', 'q1').status).toBe('pending')
  })

  it('takes back a certification this review caused, and no other', async () => {
    const mine = start('2026-12-22T15:00:02.000Z')
    await moveReviewBack(mine.client, 'v1', 'published')
    expect(mine.row('listings', 'l1').trust_tier).toBe('verified')

    const earlier = start('2026-11-01T09:00:00.000Z')
    await moveReviewBack(earlier.client, 'v1', 'published')
    expect(earlier.row('listings', 'l1').trust_tier).toBe('certified')
  })
})

describe('the email waits for Undo', () => {
  afterEach(() => vi.useRealTimers())
  const decision = { table: 'claims' as const, id: 'c1', status: 'approved', reviewedAt: AT }

  it('goes when the decision still stands', async () => {
    const send = vi.fn(async () => {})
    await sendUnlessUndone(claimDb().client, decision, send, 0)
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('never goes once it was undone, or decided again', async () => {
    const send = vi.fn(async () => {})
    const db = claimDb()
    await moveClaimBack(db.client, 'c1', 'approved')
    await sendUnlessUndone(db.client, decision, send, 0)
    Object.assign(db.row('claims', 'c1'), {
      status: 'approved',
      reviewed_at: '2026-12-22T15:01:00Z',
    })
    await sendUnlessUndone(db.client, decision, send, 0)
    expect(send).not.toHaveBeenCalled()
  })

  it('knows when it has left, whichever way the time is written', () => {
    expect(sameInstant('2026-12-22T15:00:00+00:00', AT)).toBe(true)
    expect(emailHasLeft(AT, new Date(AT).getTime() + 10_000)).toBe(false)
    expect(emailHasLeft(AT, new Date(AT).getTime() + 31_000)).toBe(true)
    expect(emailHasLeft(null)).toBe(false)
  })
})
