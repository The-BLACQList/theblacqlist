import 'server-only'

import type { createServiceClient } from '@/lib/supabase/server'

// =============================================================================
// The reviews queue: first reviews and their updates in one list (ticket 478)
// =============================================================================
// The two live in two tables. A page of the merged list is the newest (or
// oldest) `from + size` of each, sorted together, then cut. An update waits
// here only while its first review is live: until then there is nothing to put
// it under. Where review_updates isn't there yet, its reads fail and the list
// is reviews only, as before.
// =============================================================================

type ServiceClient = ReturnType<typeof createServiceClient>

export interface QueueItem {
  id: string
  isUpdate: boolean
  href: string
  place: string
  by: string | null
  rating: number
  words: string
  sent: string
  decided: string | null
}

type Named = { name: string } | null

export const updateHref = (id: string) => `/admin/reviews/updates/${id}`

/** How many updates have this status, in the shape `tabCounts` reads. */
export function countUpdates(db: ServiceClient, status: string) {
  const query = db
    .from('review_updates')
    .select('id, reviews!inner(status)', { count: 'exact', head: true })
    .eq('status', status)
  return status === 'intake' ? query.eq('reviews.status', 'published') : query
}

/** Reviews and updates together, for a tab or the number in the menu. */
export async function countReviewsAndUpdates(
  db: ServiceClient,
  status: string
): Promise<{ count: number }> {
  const [reviews, updates] = await Promise.all([
    db.from('reviews').select('id', { count: 'exact', head: true }).eq('status', status),
    countUpdates(db, status),
  ])
  return { count: (reviews.count ?? 0) + (updates.count ?? 0) }
}

/** Oldest first while waiting, newest decision first after. */
export function mergeQueue(
  reviews: QueueItem[],
  updates: QueueItem[],
  waiting: boolean
): QueueItem[] {
  const at = (r: QueueItem) => (waiting ? r.sent : r.decided)
  const time = (r: QueueItem) => new Date(at(r) ?? 0).getTime()
  return [...reviews, ...updates].sort((a, b) => (waiting ? time(a) - time(b) : time(b) - time(a)))
}

export async function reviewQueuePage(
  db: ServiceClient,
  status: string,
  from: number,
  size: number
): Promise<{ rows: QueueItem[]; total: number }> {
  const waiting = status === 'intake'
  const order = waiting ? 'created_at' : 'reviewed_at'
  const last = from + size - 1
  let updatesQuery = db
    .from('review_updates')
    .select(
      'id, body, created_at, reviewed_at, reviews!inner(status, rating, reviewer_user_id, listings(name))',
      { count: 'exact' }
    )
    .eq('status', status)
  if (waiting) updatesQuery = updatesQuery.eq('reviews.status', 'published')

  const [reviews, updates] = await Promise.all([
    db
      .from('reviews')
      .select('id, rating, title, body, created_at, reviewed_at, reviewer_user_id, listings(name)', {
        count: 'exact',
      })
      .eq('status', status)
      .order(order, { ascending: waiting, nullsFirst: false })
      .range(0, last),
    updatesQuery.order(order, { ascending: waiting, nullsFirst: false }).range(0, last),
  ])

  const rows = mergeQueue(
    (reviews.data ?? []).map((r) => ({
      id: r.id,
      isUpdate: false,
      href: `/admin/reviews/${r.id}`,
      place: (r.listings as Named)?.name ?? 'Unknown Place',
      by: r.reviewer_user_id,
      rating: r.rating,
      words: r.title || r.body || 'Stars only',
      sent: r.created_at,
      decided: r.reviewed_at,
    })),
    (updates.data ?? []).map((u) => {
      const review = u.reviews as unknown as {
        rating: number
        reviewer_user_id: string | null
        listings: Named
      }
      return {
        id: u.id,
        isUpdate: true,
        href: updateHref(u.id),
        place: review.listings?.name ?? 'Unknown Place',
        by: review.reviewer_user_id,
        rating: review.rating,
        words: u.body,
        sent: u.created_at,
        decided: u.reviewed_at,
      }
    }),
    waiting
  ).slice(from, from + size)
  return { rows, total: (reviews.count ?? 0) + (updates.count ?? 0) }
}

/** The next one waiting after this, of either kind: where the focus goes. */
export async function nextWaitingId(
  db: ServiceClient,
  id: string,
  sent: string
): Promise<string | null> {
  const [review, update] = await Promise.all([
    db
      .from('reviews')
      .select('id, created_at')
      .eq('status', 'intake')
      .neq('id', id)
      .gte('created_at', sent)
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle(),
    db
      .from('review_updates')
      .select('id, created_at, reviews!inner(status)')
      .eq('status', 'intake')
      .eq('reviews.status', 'published')
      .neq('id', id)
      .gte('created_at', sent)
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle(),
  ])
  const [first] = [review.data, update.data]
    .filter((r) => r !== null && r !== undefined)
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
  return first?.id ?? null
}
