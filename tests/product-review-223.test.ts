// =============================================================================
// Ticket 223 (+355): product review queue, spot checks, shopper reports,
// strikes and Proof Photos. The database rules (purchasable view, guard,
// strike counters, proof bucket) are in tests/migrations/product-review.test.ts.
// =============================================================================

import { createElement } from 'react'
import { render } from '@react-email/components'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  APPEAL_DAYS,
  LISTING_REPORT_REASONS,
  PROOF_DAYS,
  REJECT_REASONS,
  REVIEW_KIND_LABELS,
  canRequestProof,
  planProofSweep,
  proofDueAt,
  reportsHide,
  reportCountsToHide,
  countingReporterKeys,
  reviewItemKind,
  staysLiveWhileWaiting,
  type ProofRow,
} from '@/lib/marketplace/moderation'
import { SPOT_CHECK_RATE, STAGE_LABELS, productStage, reviewOnSend } from '@/lib/marketplace/productReview'

type Op = [string, ...unknown[]]
interface Query {
  table: string
  ops: Op[]
}
type Responder = (q: Query, kind: 'single' | 'list') => { data: unknown; error: unknown }

/** A Supabase stand-in: records every chained call, answers from `respond`. */
function fakeDb(respond: Responder, rpcRespond: (fn: string, args: unknown) => { data: unknown; error: unknown } = () => ({ data: null, error: null })) {
  const queries: Query[] = []
  const rpcs: [string, unknown][] = []
  const removed: string[][] = []
  const client = {
    from(table: string) {
      const q: Query = { table, ops: [] }
      queries.push(q)
      const b: unknown = new Proxy(
        {},
        {
          get(_t, prop: string) {
            if (prop === 'then') {
              return (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) =>
                Promise.resolve(respond(q, 'list')).then(res, rej)
            }
            if (prop === 'maybeSingle') return () => Promise.resolve(respond(q, 'single'))
            return (...args: unknown[]) => {
              q.ops.push([prop, ...args])
              return b
            }
          },
        }
      )
      return b
    },
    async rpc(fn: string, args: unknown) {
      rpcs.push([fn, args])
      return rpcRespond(fn, args)
    },
    storage: {
      from: () => ({
        remove: async (paths: string[]) => {
          removed.push(paths)
          return { data: null, error: null }
        },
      }),
    },
    auth: {
      getUser: async () => ({ data: { user: h.user } }),
      admin: { getUserById: async () => ({ data: { user: { email: 'seller@example.test' } } }) },
    },
  }
  const has = (q: Query, op: string) => q.ops.some((o) => o[0] === op)
  const arg = (q: Query, op: string) => q.ops.find((o) => o[0] === op)?.[1]
  const updates = (table: string) => queries.filter((q) => q.table === table && has(q, 'update')).map((q) => arg(q, 'update'))
  return { client, queries, rpcs, removed, has, arg, updates }
}

const h = vi.hoisted(() => ({
  user: null as { id: string; created_at?: string } | null,
  userClient: null as unknown,
  serviceClient: null as unknown,
  rateOk: true,
  shopSelling: true,
  getAdminSession: vi.fn(),
  writeAuditLog: vi.fn(async () => {}),
  revalidatePath: vi.fn(),
  sendEmail: vi.fn(async () => ({ ok: true })),
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => h.userClient,
  createServiceClient: () => h.serviceClient,
}))
vi.mock('@/lib/security/rate-limit', () => ({
  checkRateLimit: async () => h.rateOk,
  getClientIp: () => '203.0.113.9',
  hashRateLimitKey: (s: string) => `hash:${s}`,
}))
vi.mock('@/lib/marketplace/purchasable', () => ({
  PURCHASABLE_PRODUCTS_VIEW: 'marketplace_products_purchasable',
  isShopSelling: () => h.shopSelling,
}))
vi.mock('@/lib/admin/guard', () => ({
  getAdminSession: h.getAdminSession,
  writeAuditLog: h.writeAuditLog,
}))
vi.mock('next/cache', () => ({ revalidatePath: h.revalidatePath }))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('@/lib/email/resend', () => ({ sendEmail: h.sendEmail }))

import { reportListingAction } from '@/lib/actions/marketplace/reportListing'
import { clearStrikesAction, productReviewAction } from '@/lib/actions/admin/productReview'
import { approveProduct, decideHeldPhoto, rejectProduct } from '@/lib/marketplace/reviewDecisions'
import { sweepProofRequests } from '@/lib/marketplace/proofSweep'
import { SHOP_SELLER_PREVIEWS } from '@/components/admin/ShopSellerEmailPreviews'

const PRODUCT = '33333333-3333-4333-8333-333333333333'
const LISTING = '11111111-1111-4111-8111-111111111111'
const QUEUE = '44444444-4444-4444-8444-444444444444'
const DAY = 86_400_000

beforeEach(() => {
  vi.clearAllMocks()
  h.user = null
  h.rateOk = true
  h.shopSelling = true
  h.getAdminSession.mockResolvedValue({ user: { id: 'admin-1' }, role: 'admin' })
})

// ── Who gets looked at ───────────────────────────────────────────────────────

/** Mulberry32: a seeded random, so the spot-check rate is the same every run. */
function seeded(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

describe('review on send', () => {
  it("queues a new seller's first 3 products; the 4th goes live at once", () => {
    let approved = 0
    const outcomes = [1, 2, 3, 4].map(() => {
      const trust = approved >= 3 ? ('trusted' as const) : ('new' as const)
      const out = reviewOnSend({
        trust,
        current: 'pending',
        restricted: false,
        restrictedApprovedBefore: false,
        alreadyQueued: false,
        random: () => 0.99,
      })
      // The admin approves each queued one (seller_record_approval counts it).
      if (out.queue) approved++
      return out
    })
    expect(outcomes.slice(0, 3).every((o) => o.reviewStatus === 'pending' && o.queue?.details.reason === 'new_seller')).toBe(true)
    expect(outcomes[3]).toMatchObject({ reviewStatus: 'approved', approveNow: true, queue: null })
  })

  it('spot checks about 1 in 10 of a trusted seller’s products (seeded)', () => {
    const random = seeded(223)
    const n = 2000
    let spot = 0
    for (let i = 0; i < n; i++) {
      const out = reviewOnSend({
        trust: 'trusted',
        current: 'pending',
        restricted: false,
        restrictedApprovedBefore: false,
        alreadyQueued: false,
        random,
      })
      expect(out.reviewStatus).toBe('approved')
      if (out.queue?.details.reason === 'spot_check') spot++
    }
    expect(SPOT_CHECK_RATE).toBe(0.1)
    expect(spot / n).toBeGreaterThan(0.08)
    expect(spot / n).toBeLessThan(0.12)
  })

  it('reads an approved product hidden by reports or a late proof as Hidden', () => {
    expect(productStage('active', 'approved', '2026-12-11T00:00:00Z')).toBe('hidden')
    expect(productStage('active', 'approved', null)).toBe('live')
    expect(productStage('active', 'rejected', '2026-12-11T00:00:00Z')).toBe('not_approved')
    expect(STAGE_LABELS.hidden).toBe('Hidden')
  })
})

describe('moderation rules', () => {
  it('has the 7 shopper reasons, Doesn’t Match the Item first', () => {
    // 5 from 223, plus Photo Looks AI-Made and Suspicious Seller from 217.
    expect(LISTING_REPORT_REASONS).toHaveLength(7)
    expect(LISTING_REPORT_REASONS[0].label).toBe('Doesn’t Match the Item')
  })

  it('hides at 3 different reporters', () => {
    expect(reportsHide(2)).toBe(false)
    expect(reportsHide(3)).toBe(true)
    const now = new Date('2026-12-12T12:00:00Z')
    expect(reportCountsToHide('2026-12-05T12:00:00Z', now)).toBe(true)
    expect(reportCountsToHide('2026-12-06T12:00:00Z', now)).toBe(false)
    expect(reportCountsToHide(null, now)).toBe(false)
    expect(reportCountsToHide('not a date', now)).toBe(false)
    expect(
      [...countingReporterKeys([{ reporter_key: 'a', counts: true }, { reporter_key: 'b', signed_in: true }, { reporter_key: 'c', signed_in: false }, { reporter_key: 'd', counts: false, signed_in: true }, null])]
    ).toEqual(['a', 'b'])
  })

  it('reads the queue kind and what each allows', () => {
    expect(reviewItemKind('listing_report', {})).toBe('listing_report')
    expect(reviewItemKind('product_review', { reason: 'spot_check' })).toBe('spot_check')
    expect(reviewItemKind('product_review', { reason: 'held_photo' })).toBe('held_photo')
    expect(reviewItemKind('product_review', null)).toBe('new_seller')
    expect(staysLiveWhileWaiting('spot_check')).toBe(true)
    expect(staysLiveWhileWaiting('new_seller')).toBe(false)
    // 355: a Proof Photo is asked for on a report or a spot check, nothing else.
    expect(canRequestProof('spot_check')).toBe(true)
    expect(canRequestProof('listing_report')).toBe(true)
    expect(canRequestProof('new_seller')).toBe(false)
    expect(canRequestProof('held_photo')).toBe(false)
  })

  it('gives 7 days for a proof and 14 to appeal', () => {
    const t = new Date('2026-12-11T15:00:00Z')
    expect(proofDueAt(t).getTime() - t.getTime()).toBe(PROOF_DAYS * DAY)
    expect(APPEAL_DAYS).toBe(14)
  })
})

describe('planProofSweep', () => {
  const start = new Date('2026-12-01T12:00:00Z')
  const row = (over: Partial<ProofRow> = {}): ProofRow => ({
    id: 'r1',
    status: 'requested',
    requested_at: start.toISOString(),
    due_at: new Date(start.getTime() + 7 * DAY).toISOString(),
    reminded_at: null,
    overdue_at: null,
    closed_at: null,
    ...over,
  })
  const at = (days: number) => new Date(start.getTime() + days * DAY)

  it('does nothing before day 5', () => {
    expect(planProofSweep([row()], at(4.9))).toEqual({ remind: [], overdue: [], purge: [] })
  })
  it('reminds once on day 5', () => {
    expect(planProofSweep([row()], at(5)).remind).toEqual(['r1'])
    expect(planProofSweep([row({ reminded_at: at(5).toISOString() })], at(6)).remind).toEqual([])
  })
  it('makes it overdue once after 7 days with no upload', () => {
    expect(planProofSweep([row()], at(7)).overdue).toEqual(['r1'])
    expect(planProofSweep([row({ overdue_at: at(7).toISOString() })], at(8)).overdue).toEqual([])
    expect(planProofSweep([row({ status: 'uploaded' })], at(8)).overdue).toEqual([])
  })
  it('purges 90 days after the case closes', () => {
    const closed = row({ status: 'approved', closed_at: at(2).toISOString() })
    expect(planProofSweep([closed], at(91)).purge).toEqual([])
    expect(planProofSweep([closed], at(92)).purge).toEqual(['r1'])
  })
})

// ── Report This Listing ──────────────────────────────────────────────────────

describe('reportListingAction', () => {
  const OLD = new Date(Date.now() - 30 * 86_400_000).toISOString()
  const NEW = new Date(Date.now() - 2 * 86_400_000).toISOString()
  function setup(opts: { visible?: boolean; openKeys?: string[]; openDetails?: Record<string, unknown>[] } = {}) {
    const { visible = true, openKeys = [] } = opts
    const openDetails = opts.openDetails ?? openKeys.map((k) => ({ reporter_key: k, counts: true }))
    const user = fakeDb(() => ({ data: null, error: null }))
    const service = fakeDb((q) => {
      if (q.table === 'marketplace_products_purchasable') {
        return { data: visible ? { id: PRODUCT, global_slug: 'shea-cream' } : null, error: null }
      }
      if (q.table === 'moderation_queue' && !q.ops.some((o) => o[0] === 'insert')) {
        return { data: openDetails.map((details, i) => ({ id: `q${i}`, details })), error: null }
      }
      return { data: null, error: null }
    })
    h.userClient = user.client
    h.serviceClient = service.client
    const inserts = () =>
      service.queries.filter((q) => q.table === 'moderation_queue' && service.has(q, 'insert')).map((q) => service.arg(q, 'insert'))
    return { service, inserts }
  }
  const input = { productId: PRODUCT, reason: 'doesnt_match', note: '  Got a different color  ' }

  it('takes a report from a signed-out shopper, keyed by a hash of the IP', async () => {
    const { inserts, service } = setup()
    expect(await reportListingAction(input)).toEqual({ ok: true })
    expect(inserts()).toEqual([
      expect.objectContaining({
        entity_id: PRODUCT,
        entity_type: 'product',
        queue_type: 'listing_report',
        status: 'pending',
        submitted_by: null,
        details: { reason: 'doesnt_match', note: 'Got a different color', reporter_key: 'hash:ip:203.0.113.9', signed_in: false, counts: false },
      }),
    ])
    expect(service.updates('marketplace_products')).toEqual([])
  })

  it('is rate-limited', async () => {
    const { inserts } = setup()
    h.rateOk = false
    const res = await reportListingAction(input)
    expect(res.ok).toBe(false)
    expect(inserts()).toEqual([])
  })

  it('counts the same person once', async () => {
    h.user = { id: 'u1' }
    const { inserts } = setup({ openKeys: ['hash:user:u1', 'hash:ip:x'] })
    expect(await reportListingAction(input)).toEqual({ ok: true })
    expect(inserts()).toEqual([])
  })

  it('hides the product at the 3rd different reporter', async () => {
    h.user = { id: 'u3', created_at: OLD }
    const { service, inserts } = setup({ openKeys: ['hash:user:u1', 'hash:user:u2'] })
    expect(await reportListingAction(input)).toEqual({ ok: true })
    expect((inserts()[0] as { details: unknown }).details).toMatchObject({ signed_in: true, counts: true })
    expect(service.updates('marketplace_products')).toEqual([
      { hidden_at: expect.any(String), hidden_reason: 'reports' },
    ])
    expect(h.revalidatePath).toHaveBeenCalledWith('/marketplace/products/shea-cream')
  })

  // Shop sweep M7: three throwaway IPs or new accounts can't hide a product.
  it('queues but never hides on a signed-out 3rd report', async () => {
    const { service, inserts } = setup({ openKeys: ['hash:user:u1', 'hash:user:u2'] })
    expect(await reportListingAction(input)).toEqual({ ok: true })
    expect(inserts()).toHaveLength(1)
    expect(service.updates('marketplace_products')).toEqual([])
  })

  it('does not count an account younger than 7 days', async () => {
    h.user = { id: 'u3', created_at: NEW }
    const { service, inserts } = setup({ openKeys: ['hash:user:u1', 'hash:user:u2'] })
    expect(await reportListingAction(input)).toEqual({ ok: true })
    expect((inserts()[0] as { details: unknown }).details).toMatchObject({ signed_in: true, counts: false })
    expect(service.updates('marketplace_products')).toEqual([])
  })

  it('leaves open reports that do not count out of the 3', async () => {
    h.user = { id: 'u3', created_at: OLD }
    const { service } = setup({
      openDetails: [
        { reporter_key: 'hash:ip:a', signed_in: false, counts: false },
        { reporter_key: 'hash:ip:b', signed_in: false },
        { reporter_key: 'hash:user:u1', signed_in: true },
      ],
    })
    expect(await reportListingAction(input)).toEqual({ ok: true })
    expect(service.updates('marketplace_products')).toEqual([])
  })

  it('refuses a product shoppers cannot see, a bad reason, or a closed Shop', async () => {
    setup({ visible: false })
    expect((await reportListingAction(input)).ok).toBe(false)
    setup()
    expect(await reportListingAction({ ...input, reason: 'meh' })).toEqual({ ok: false, error: 'Pick a reason.' })
    h.shopSelling = false
    expect((await reportListingAction(input)).ok).toBe(false)
  })
})

// ── Admin decisions ──────────────────────────────────────────────────────────

function form(fields: Record<string, string>) {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.set(k, v)
  return f
}

function decisionDb(opts: {
  queueType?: string
  details?: Record<string, unknown>
  reviewStatus?: string
  approval?: { approved_count: number; trust: string }
  strike?: { strikes: number; suspended_now: boolean }
}) {
  const { queueType = 'product_review', details = { reason: 'new_seller' }, reviewStatus = 'pending' } = opts
  return fakeDb(
    (q, kind) => {
      if (q.table === 'moderation_queue' && kind === 'single') {
        return { data: { id: QUEUE, queue_type: queueType, entity_id: PRODUCT, status: 'pending', details }, error: null }
      }
      if (q.table === 'marketplace_products' && kind === 'single') {
        return {
          data: {
            id: PRODUCT,
            name: 'Shea Cream',
            listing_id: LISTING,
            global_slug: 'shea-cream',
            status: 'active',
            review_status: reviewStatus,
            hidden_reason: null,
          },
          error: null,
        }
      }
      if (q.table === 'listings') return { data: { name: 'Golden Hour Goods', owner_user_id: 'owner-1' }, error: null }
      return { data: [], error: null }
    },
    (fn) => {
      if (fn === 'seller_record_approval') return { data: [opts.approval ?? { approved_count: 1, trust: 'new' }], error: null }
      if (fn === 'seller_add_strike') return { data: [opts.strike ?? { strikes: 1, suspended_now: false }], error: null }
      return { data: null, error: null }
    }
  )
}

describe('productReviewAction', () => {
  it('refuses a visitor who is not an admin', async () => {
    h.getAdminSession.mockResolvedValue(null)
    const res = await productReviewAction(null, form({ queue_id: QUEUE, decision: 'approve' }))
    expect(res).toEqual({ ok: false, error: 'You do not have permission to perform this action.' })
  })

  it('needs a reason to reject', async () => {
    h.serviceClient = decisionDb({}).client
    const res = await productReviewAction(null, form({ queue_id: QUEUE, decision: 'reject' }))
    expect(res).toEqual({ ok: false, error: 'Pick a reason.' })
  })

  it('approves a waiting product, counts it, emails the seller and writes the audit log', async () => {
    const db = decisionDb({ approval: { approved_count: 3, trust: 'trusted' } })
    h.serviceClient = db.client
    const res = await productReviewAction(null, form({ queue_id: QUEUE, decision: 'approve' }))
    expect(res).toEqual({ ok: true, message: 'Approved. The seller is trusted now. We emailed the seller.' })
    expect(db.updates('marketplace_products')[0]).toMatchObject({ review_status: 'approved', approved_by: 'admin-1' })
    expect(db.rpcs).toEqual([['seller_record_approval', { p_listing_id: LISTING }]])
    expect(h.sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: 'seller@example.test', subject: 'Your Product Is Approved' }))
    expect(h.writeAuditLog).toHaveBeenCalledWith(expect.objectContaining({ action: 'shop_product_approve', targetId: PRODUCT }))
  })

  it('passes a spot check without counting it again or emailing', async () => {
    const db = decisionDb({ details: { reason: 'spot_check' }, reviewStatus: 'approved' })
    h.serviceClient = db.client
    expect(await approveProduct(db.client as never, 'admin-1', QUEUE)).toEqual({ ok: true, message: 'Approved. It stays live.' })
    expect(db.rpcs).toEqual([])
    expect(h.sendEmail).not.toHaveBeenCalled()
  })

  it('reject + strike at the 3rd strike pauses the seller and sends 3 emails', async () => {
    const db = decisionDb({ strike: { strikes: 3, suspended_now: true } })
    const res = await rejectProduct(db.client as never, 'admin-1', QUEUE, { reason: 'photos_not_real', note: null, strike: true })
    expect(res).toEqual({ ok: true, message: 'Not approved, strike 3 of 3, the seller is paused. We emailed the seller.' })
    expect(db.updates('marketplace_products')[0]).toMatchObject({ review_status: 'rejected', hidden_at: null })
    expect(h.sendEmail.mock.calls.map((c) => (c as unknown as [{ subject: string }])[0].subject)).toEqual([
      'Your Product Was Not Approved',
      'A Strike on Your Shop',
      'Your Shop Is Paused',
    ])
    expect(h.writeAuditLog).toHaveBeenCalledWith(expect.objectContaining({ action: 'shop_seller_suspended' }))
  })

  it('will not approve a held photo card as a product', async () => {
    const db = decisionDb({ details: { reason: 'held_photo' } })
    expect((await approveProduct(db.client as never, 'admin-1', QUEUE)).ok).toBe(false)
    expect(db.updates('marketplace_products')).toEqual([])
  })
})

describe('held photos (355)', () => {
  function heldDb() {
    return fakeDb(heldRespond)
  }
  function heldRespond(q: Query, kind: 'single' | 'list'): { data: unknown; error: unknown } {
    {
      if (q.table === 'moderation_queue' && kind === 'single') {
        return {
          data: { id: QUEUE, queue_type: 'product_review', entity_id: PRODUCT, status: 'pending', details: { reason: 'held_photo', image_id: 'img-1' } },
          error: null,
        }
      }
      if (q.table === 'product_images' && kind === 'single') {
        return { data: { id: 'img-1', product_id: PRODUCT, storage_path: 'p/img-1.jpg', kind: 'real', review_status: 'held' }, error: null }
      }
      if (q.table === 'marketplace_products' && kind === 'single') {
        return { data: { id: PRODUCT, name: 'Shea Cream', listing_id: LISTING, global_slug: 'shea-cream', status: 'active', review_status: 'approved', hidden_reason: null }, error: null }
      }
      return { data: null, error: null }
    }
  }

  it('Approve puts the photo in the gallery as real, with no strike', async () => {
    const db = heldDb()
    expect(await decideHeldPhoto(db.client as never, 'admin-1', QUEUE, 'approve')).toEqual({ ok: true, message: 'Photo approved. It shows as real.' })
    expect(db.updates('product_images')).toEqual([{ review_status: 'ok' }])
    expect(db.rpcs).toEqual([])
    expect(h.revalidatePath).toHaveBeenCalledWith('/marketplace/products/shea-cream')
  })

  it('Approve makes the photo the cover when it is the first one showing (shop sweep H2)', async () => {
    const db = fakeDb((q, kind) => {
      if (q.table === 'product_images' && kind === 'list') {
        return { data: [{ kind: 'real', position: 0, storage_path: 'p/img-1.jpg', review_status: 'ok', provenance: null }], error: null }
      }
      return heldRespond(q, kind)
    })
    await decideHeldPhoto(db.client as never, 'admin-1', QUEUE, 'approve')
    const cover = db.updates('marketplace_products').find((u) => u && typeof u === 'object' && 'cover_image_url' in u) as
      | { cover_image_url: string }
      | undefined
    expect(cover?.cover_image_url).toMatch(/\/storage\/v1\/object\/public\/listing-media\/p\/img-1\.jpg$/)
  })

  it('Move to Styled and Remove', async () => {
    let db = heldDb()
    await decideHeldPhoto(db.client as never, 'admin-1', QUEUE, 'styled')
    expect(db.updates('product_images')[0]).toMatchObject({ kind: 'styled', review_status: 'ok' })
    db = heldDb()
    await decideHeldPhoto(db.client as never, 'admin-1', QUEUE, 'remove')
    expect(db.updates('product_images')).toEqual([{ review_status: 'removed' }])
    expect(db.removed).toEqual([['p/img-1.jpg']])
    expect(db.rpcs).toEqual([])
  })
})

describe('clearStrikesAction', () => {
  it('is for the founder only', async () => {
    const res = await clearStrikesAction(null, form({ listing_id: LISTING, note: 'Talked it through' }))
    expect(res).toEqual({ ok: false, error: 'You do not have permission to perform this action.' })
  })

  it('needs a note', async () => {
    h.getAdminSession.mockResolvedValue({ user: { id: 'founder' }, role: 'super_admin' })
    expect(await clearStrikesAction(null, form({ listing_id: LISTING }))).toEqual({ ok: false, error: 'Add a note saying why.' })
  })
})

// ── The daily sweep ──────────────────────────────────────────────────────────

describe('sweepProofRequests', () => {
  it('reminds, hides and purges, each once', async () => {
    const start = new Date('2026-12-01T12:00:00Z')
    const base = { product_id: PRODUCT, listing_id: LISTING, storage_path: null, reminded_at: null, overdue_at: null, closed_at: null }
    const rows = [
      { ...base, id: 'remind', status: 'requested', requested_at: new Date(start.getTime() + 3 * DAY).toISOString(), due_at: new Date(start.getTime() + 10 * DAY).toISOString() },
      { ...base, id: 'late', status: 'requested', requested_at: start.toISOString(), due_at: new Date(start.getTime() + 7 * DAY).toISOString() },
      { ...base, id: 'old', status: 'approved', requested_at: start.toISOString(), due_at: start.toISOString(), closed_at: new Date(start.getTime() - 95 * DAY).toISOString(), storage_path: 'old/x.jpg' },
    ]
    const db = fakeDb((q, kind) => {
      if (q.table === 'product_proof_requests' && kind === 'list' && !db.has(q, 'delete')) return { data: rows, error: null }
      if (q.table === 'product_proof_requests' && kind === 'single') return { data: { id: 'x' }, error: null }
      if (q.table === 'listings') return { data: { name: 'Golden Hour Goods', owner_user_id: 'owner-1' }, error: null }
      if (q.table === 'marketplace_products' && kind === 'single') return { data: { name: 'Shea Cream' }, error: null }
      return { data: null, error: null }
    })
    const res = await sweepProofRequests(db.client as never, new Date(start.getTime() + 8 * DAY + 1000))
    expect(res).toEqual({ reminded: 1, hidden: 1, purged: 1, failed: 0 })
    expect(db.updates('marketplace_products')).toEqual([{ hidden_at: expect.any(String), hidden_reason: 'proof_overdue' }])
    expect(db.removed).toEqual([['old/x.jpg']])
    expect(h.sendEmail.mock.calls.map((c) => (c as unknown as [{ subject: string }])[0].subject).sort()).toEqual([
      'Reminder: Your Proof Photo Is Due Soon',
      'Your Product Is Hidden Until We See a Proof Photo',
    ])
  })
})

// ── Copy ─────────────────────────────────────────────────────────────────────

describe('copy', () => {
  const BANNED = /\b(verified|confirmed|all|every|only)\b|100%|—/i
  const titleCase = (s: string) =>
    s
      .split(/\s+/)
      .filter((w) => !/^(a|an|the|and|or|of|to|in|on|for|at|by|is|it|as|with)$/i.test(w))
      .every((w) => /^[^a-z]/.test(w))

  it('keeps labels Title Case and free of banned words', () => {
    const labels = [
      ...LISTING_REPORT_REASONS.map((r) => r.label),
      ...REJECT_REASONS.map((r) => r.label),
      ...Object.values(REVIEW_KIND_LABELS),
      ...SHOP_SELLER_PREVIEWS.map((p) => p.subject),
    ]
    for (const l of labels) {
      expect(l, l).not.toMatch(BANNED)
      expect(titleCase(l), l).toBe(true)
    }
  })

  it('renders every seller email without banned words', async () => {
    for (const p of SHOP_SELLER_PREVIEWS) {
      const text = await render(createElement(() => p.email), { plainText: true })
      expect(text.length, p.key).toBeGreaterThan(100)
      expect(text, p.key).not.toMatch(/\bverified\b|100%|—/i)
    }
  })
})
