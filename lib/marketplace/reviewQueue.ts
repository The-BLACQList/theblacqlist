// =============================================================================
// What /admin/marketplace/review shows (ticket 223 + 355)
// =============================================================================
// One card per question: each product_review row is its own card, and a
// product's open shopper reports fold into one card (the oldest report's id
// carries the buttons; Dismiss and Uphold answer them together). Each card
// carries the product with every photo, its variants and prices, the
// restricted attestation, and the seller's standing.
// =============================================================================

import { resolveMediaPath } from '@/lib/listings/coverImage'
import {
  LISTING_REPORT_QUEUE_TYPE,
  PRODUCT_REVIEW_QUEUE_TYPE,
  listingReportReasonLabel,
  reviewItemKind,
  type ReviewItemKind,
} from '@/lib/marketplace/moderation'
import { proofPhotoUrl, type Service } from '@/lib/marketplace/reviewDecisions'

export const REVIEW_PAGE_SIZE = 25

export type ReviewTab = 'open' | 'waiting'

export interface ReviewPhoto {
  id: string
  url: string | null
  kind: string
  position: number
  reviewStatus: string
  verdict: string | null
  aiKind: string | null
  signal: string | null
  realConfirmedAt: string | null
}

export interface ReviewVariant {
  id: string
  label: string
  priceCents: number | null
  stock: string
  isActive: boolean
}

export interface SellerStanding {
  listingId: string
  shopName: string
  trust: string
  strikes: number
  approvedCount: number
  suspendedAt: string | null
  rejectedCount: number
  liveCount: number
}

export interface ReviewReport {
  id: string
  reason: string
  note: string | null
  signedIn: boolean
  createdAt: string
}

export interface ReviewCard {
  queueId: string
  kind: ReviewItemKind
  status: string
  createdAt: string
  priority: number
  product: {
    id: string
    name: string
    slug: string
    description: string | null
    status: string
    reviewStatus: string
    hiddenReason: string | null
    productKind: string
    madeWithAi: boolean
    restrictedCategory: string | null
    restrictedAttestedAt: string | null
    priceCents: number | null
  }
  photos: ReviewPhoto[]
  /** For a held photo card: the photo it is about. */
  heldPhotoId: string | null
  variants: ReviewVariant[]
  seller: SellerStanding
  reports: ReviewReport[]
  proof: { requestId: string; status: string; dueAt: string; photoUrl: string | null; note: string | null } | null
}

function variantLabel(v: {
  option1_name: string | null
  option1_value: string | null
  option2_name: string | null
  option2_value: string | null
}): string {
  const parts = [
    v.option1_value ? `${v.option1_name ?? 'Option'}: ${v.option1_value}` : null,
    v.option2_value ? `${v.option2_name ?? 'Option'}: ${v.option2_value}` : null,
  ].filter(Boolean)
  return parts.length ? parts.join(' · ') : 'Default'
}

export async function loadReviewQueue(
  service: Service,
  tab: ReviewTab
): Promise<{ cards: ReviewCard[]; more: boolean }> {
  const { data: rows } = await service
    .from('moderation_queue')
    .select('id, queue_type, entity_id, status, priority, details, created_at')
    .in('queue_type', [PRODUCT_REVIEW_QUEUE_TYPE, LISTING_REPORT_QUEUE_TYPE])
    .eq('status', tab === 'open' ? 'pending' : 'assigned')
    .order('priority', { ascending: false })
    .order('created_at', { ascending: true })
    .limit(200)
  const queue = rows ?? []

  // Fold reports into one card per product, at the oldest report's place.
  type Row = (typeof queue)[number]
  const seeds: Row[] = []
  const reportsByProduct = new Map<string, Row[]>()
  for (const r of queue) {
    if (r.queue_type === LISTING_REPORT_QUEUE_TYPE) {
      const list = reportsByProduct.get(r.entity_id)
      if (list) {
        list.push(r)
        continue
      }
      reportsByProduct.set(r.entity_id, [r])
    }
    seeds.push(r)
  }
  const more = seeds.length > REVIEW_PAGE_SIZE
  const page = seeds.slice(0, REVIEW_PAGE_SIZE)
  const productIds = [...new Set(page.map((r) => r.entity_id))]
  if (productIds.length === 0) return { cards: [], more: false }

  const [{ data: products }, { data: images }, { data: variants }, { data: proofs }] = await Promise.all([
    service
      .from('marketplace_products')
      .select(
        'id, name, global_slug, description, status, review_status, hidden_reason, product_kind, made_with_ai, restricted_category, restricted_attested_at, price_cents, listing_id'
      )
      .in('id', productIds),
    service
      .from('product_images')
      .select('id, product_id, storage_path, kind, position, review_status, provenance, real_confirmed_at')
      .in('product_id', productIds)
      .neq('review_status', 'removed')
      .order('position', { ascending: true }),
    service
      .from('product_variants')
      .select(
        'id, product_id, option1_name, option1_value, option2_name, option2_value, price_cents, stock_mode, quantity, is_active, position'
      )
      .in('product_id', productIds)
      .order('position', { ascending: true }),
    service
      .from('product_proof_requests')
      .select('id, product_id, status, due_at, storage_path, note')
      .in('product_id', productIds)
      .in('status', ['requested', 'uploaded']),
  ])

  const listingIds = [...new Set((products ?? []).map((p) => p.listing_id))]
  const [{ data: listings }, { data: standing }, { data: history }, live] = await Promise.all([
    service.from('listings').select('id, name').in('id', listingIds),
    service
      .from('seller_status')
      .select('listing_id, trust, approved_count, suspended_at')
      .in('listing_id', listingIds),
    service.from('marketplace_products').select('listing_id, status, review_status').in('listing_id', listingIds),
    liveStrikes(service, listingIds),
  ])

  const productById = new Map((products ?? []).map((p) => [p.id, p]))
  const proofByProduct = new Map((proofs ?? []).map((p) => [p.product_id, p]))
  const cards: ReviewCard[] = []
  for (const row of page) {
    const p = productById.get(row.entity_id)
    if (!p) continue
    const details = (row.details ?? {}) as Record<string, unknown>
    const kind = reviewItemKind(row.queue_type, details)
    const s = (standing ?? []).find((x) => x.listing_id === p.listing_id)
    const mine = (history ?? []).filter((h) => h.listing_id === p.listing_id)
    const proofRow = proofByProduct.get(p.id)
    const reports = kind === 'listing_report' ? (reportsByProduct.get(p.id) ?? []) : []

    cards.push({
      queueId: row.id,
      kind,
      status: row.status,
      createdAt: row.created_at,
      priority: row.priority ?? 0,
      product: {
        id: p.id,
        name: p.name,
        slug: p.global_slug,
        description: p.description,
        status: p.status,
        reviewStatus: p.review_status,
        hiddenReason: p.hidden_reason,
        productKind: p.product_kind,
        madeWithAi: p.made_with_ai,
        restrictedCategory: p.restricted_category,
        restrictedAttestedAt: p.restricted_attested_at,
        priceCents: p.price_cents,
      },
      photos: (images ?? [])
        .filter((i) => i.product_id === p.id)
        .map((i) => {
          const prov = (i.provenance ?? {}) as { verdict?: string; kind?: string | null; signal?: string | null }
          return {
            id: i.id,
            url: resolveMediaPath(i.storage_path),
            kind: i.kind,
            position: i.position,
            reviewStatus: i.review_status,
            verdict: prov.verdict ?? null,
            aiKind: prov.kind ?? null,
            signal: prov.signal ?? null,
            realConfirmedAt: i.real_confirmed_at,
          }
        }),
      heldPhotoId: kind === 'held_photo' && typeof details.image_id === 'string' ? details.image_id : null,
      variants: (variants ?? [])
        .filter((v) => v.product_id === p.id)
        .map((v) => ({
          id: v.id,
          label: variantLabel(v),
          priceCents: v.price_cents,
          stock: v.stock_mode === 'unlimited' ? 'Unlimited' : `${v.quantity} in Stock`,
          isActive: v.is_active,
        })),
      seller: {
        listingId: p.listing_id,
        shopName: (listings ?? []).find((l) => l.id === p.listing_id)?.name ?? 'Unknown Shop',
        trust: s?.trust ?? 'new',
        strikes: live.get(p.listing_id) ?? 0,
        approvedCount: s?.approved_count ?? 0,
        suspendedAt: s?.suspended_at ?? null,
        rejectedCount: mine.filter((h) => h.review_status === 'rejected').length,
        liveCount: mine.filter((h) => h.status === 'active' && h.review_status === 'approved').length,
      },
      reports: reports.map((r) => {
        const d = (r.details ?? {}) as { reason?: string; note?: string | null; signed_in?: boolean }
        return {
          id: r.id,
          reason: listingReportReasonLabel(d.reason),
          note: d.note ?? null,
          signedIn: d.signed_in === true,
          createdAt: r.created_at,
        }
      }),
      proof: proofRow
        ? {
            requestId: proofRow.id,
            status: proofRow.status,
            dueAt: proofRow.due_at,
            note: proofRow.note,
            photoUrl:
              kind === 'proof_uploaded' && proofRow.storage_path
                ? await proofPhotoUrl(service, proofRow.storage_path)
                : null,
          }
        : null,
    })
  }
  return { cards, more }
}

/** Counts for the tabs and /admin/marketplace. Reports count once per product. */
export async function reviewQueueCounts(
  service: Service
): Promise<{ toReview: number; waitingOnSeller: number; reportedProducts: number; heldPhotos: number }> {
  const { data } = await service
    .from('moderation_queue')
    .select('queue_type, entity_id, status, details')
    .in('queue_type', [PRODUCT_REVIEW_QUEUE_TYPE, LISTING_REPORT_QUEUE_TYPE])
    .in('status', ['pending', 'assigned'])
  const rows = data ?? []
  const reported = new Set(rows.filter((r) => r.queue_type === LISTING_REPORT_QUEUE_TYPE).map((r) => r.entity_id))
  const pendingReviews = rows.filter((r) => r.status === 'pending' && r.queue_type === PRODUCT_REVIEW_QUEUE_TYPE)
  const pendingReported = new Set(
    rows.filter((r) => r.status === 'pending' && r.queue_type === LISTING_REPORT_QUEUE_TYPE).map((r) => r.entity_id)
  )
  return {
    toReview: pendingReviews.length + pendingReported.size,
    waitingOnSeller: rows.filter((r) => r.status === 'assigned').length,
    reportedProducts: reported.size,
    heldPhotos: pendingReviews.filter((r) => reviewItemKind(r.queue_type, r.details) === 'held_photo').length,
  }
}

/**
 * Strikes that still count, per seller: each drops off 6 months after it was
 * given (Seller Agreement 21.1). Null asks for every seller who has one.
 */
async function liveStrikes(service: Service, listingIds: string[] | null): Promise<Map<string, number>> {
  const { data, error } = await service.rpc('seller_live_strikes', listingIds ? { p_listing_ids: listingIds } : {})
  if (error) throw new Error(`strikes read failed: ${error.message}`)
  return new Map((data ?? []).map((s) => [s.listing_id, s.strikes]))
}

/** Sellers with a live strike or a pause, for Clear Strikes. */
export async function sellersWithStrikes(service: Service): Promise<SellerStanding[]> {
  const live = await liveStrikes(service, null)
  // A pause outlives its strikes: the founder lifts it.
  const paused = 'suspended_at.not.is.null'
  const { data } = await service
    .from('seller_status')
    .select('listing_id, trust, approved_count, suspended_at')
    .or(live.size > 0 ? `${paused},listing_id.in.(${[...live.keys()].slice(0, 100).join(',')})` : paused)
    .limit(100)
  const strikesOf = (id: string) => live.get(id) ?? 0
  const rows = (data ?? []).sort((a, b) => strikesOf(b.listing_id) - strikesOf(a.listing_id))
  if (rows.length === 0) return []
  const { data: listings } = await service
    .from('listings')
    .select('id, name')
    .in(
      'id',
      rows.map((r) => r.listing_id)
    )
  return rows.map((r) => ({
    listingId: r.listing_id,
    shopName: (listings ?? []).find((l) => l.id === r.listing_id)?.name ?? 'Unknown Shop',
    trust: r.trust,
    strikes: strikesOf(r.listing_id),
    approvedCount: r.approved_count,
    suspendedAt: r.suspended_at,
    rejectedCount: 0,
    liveCount: 0,
  }))
}
