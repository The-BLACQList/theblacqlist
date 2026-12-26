import 'server-only'

import { updateHref } from '@/lib/admin/reviewQueue'
import { createServiceClient } from '@/lib/supabase/server'

/** One thing an admin or an owner decided, for the overview's activity list. */
export interface RecentDecision {
  id: string
  /** The stored status, drawn as a pill: approved, rejected, published, removed. */
  status: string
  /** "Claim for Southern Queenz". */
  title: string
  href: string
  /** The reason saved with a rejection. */
  reason: string | null
  /** "You", a name, or "The Owner" for a receipt an owner decided. */
  by: string
  at: string
}

type Named = { name: string | null } | null

/**
 * Ticket 427: the latest decisions across the queues that save who
 * decided and when (claims, receipts, reviews and their updates). There is no table of decisions,
 * so each queue gives its newest `limit` and the newest of those win. Pending
 * rows are never here: they are the counts above the list.
 */
export async function getRecentDecisions(adminId: string, limit = 4): Promise<RecentDecision[]> {
  const db = createServiceClient()
  const [claims, receipts, reviews, updates] = await Promise.all([
    db
      .from('claims')
      .select('id, status, rejection_reason, reviewed_at, reviewed_by, listings(name)')
      .in('status', ['approved', 'rejected'])
      .not('reviewed_at', 'is', null)
      .order('reviewed_at', { ascending: false })
      .limit(limit),
    db
      .from('receipt_uploads')
      .select(
        'id, status, rejection_reason, reviewed_at, reviewed_by, verified_by_role, raw_business_name, listings(name)'
      )
      .in('status', ['approved', 'rejected'])
      .not('reviewed_at', 'is', null)
      .order('reviewed_at', { ascending: false })
      .limit(limit),
    db
      .from('reviews')
      .select('id, status, rejection_reason, reviewed_at, reviewed_by, listings(name)')
      .in('status', ['published', 'rejected', 'removed'])
      .not('reviewed_at', 'is', null)
      .order('reviewed_at', { ascending: false })
      .limit(limit),
    db
      .from('review_updates')
      .select('id, status, rejection_reason, reviewed_at, reviewed_by, reviews(listings(name))')
      .in('status', ['published', 'rejected', 'removed'])
      .not('reviewed_at', 'is', null)
      .order('reviewed_at', { ascending: false })
      .limit(limit),
  ])

  const place = (l: unknown, fallback?: string | null) =>
    (l as Named)?.name ?? fallback ?? 'a Deleted Page'

  const rows = [
    ...(claims.data ?? []).map((r) => ({
      ...r,
      title: `Claim for ${place(r.listings)}`,
      href: `/admin/claims/${r.id}`,
      owner: false,
    })),
    ...(receipts.data ?? []).map((r) => ({
      ...r,
      title: `Receipt From ${place(r.listings, r.raw_business_name)}`,
      href: `/admin/receipts?status=${r.status}`,
      owner: r.verified_by_role === 'owner',
    })),
    ...(reviews.data ?? []).map((r) => ({
      ...r,
      title: `Review of ${place(r.listings)}`,
      href: `/admin/reviews/${r.id}`,
      owner: false,
    })),
    ...(updates.data ?? []).map((r) => ({
      ...r,
      title: `Update to a Review of ${place((r.reviews as { listings?: unknown } | null)?.listings)}`,
      href: updateHref(r.id),
      owner: false,
    })),
  ]
    .sort((a, b) => (a.reviewed_at! < b.reviewed_at! ? 1 : -1))
    .slice(0, limit)

  const others = [
    ...new Set(rows.map((r) => r.reviewed_by).filter((id): id is string => !!id && id !== adminId)),
  ]
  const names = new Map<string, string>()
  if (others.length > 0) {
    const { data } = await db.from('profiles').select('id, display_name').in('id', others)
    for (const p of data ?? []) if (p.display_name) names.set(p.id, p.display_name)
  }

  return rows.map((r) => ({
    id: r.id,
    status: r.status,
    title: r.title,
    href: r.href,
    reason: r.status === 'approved' || r.status === 'published' ? null : r.rejection_reason,
    by: r.owner
      ? 'The Owner'
      : r.reviewed_by === adminId
        ? 'You'
        : ((r.reviewed_by && names.get(r.reviewed_by)) ?? 'Another Admin'),
    at: r.reviewed_at!,
  }))
}
