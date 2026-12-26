import { redirect } from 'next/navigation'
import type { Metadata } from 'next'

import { createClient } from '@/lib/supabase/server'
import { getRequestUser } from '@/lib/supabase/requestUser'
import { buildEntityUrl } from '@/lib/listings/url'
import { canWriteUpdate } from '@/lib/reviews/updateRules'
import { updatesForReviews } from '@/lib/reviews/updates'
import { ReviewsView, reviewsShow } from '@/components/signed-in/member/ReviewsView'

export const metadata: Metadata = { title: 'My Reviews' }

export default async function MyReviewsPage({
  searchParams,
}: {
  searchParams?: Promise<{ show?: string | string[]; sent?: string | string[] }>
}) {
  const [supabase, user] = await Promise.all([createClient(), getRequestUser()])

  if (!user) redirect('/sign-in?next=/account/reviews')

  const { data: rows } = await supabase
    .from('reviews')
    .select(
      `
      id, rating, title, body, status, rejection_reason, created_at, owner_response,
      listings(name, slug, entity_type, owner_user_id, cities!listings_city_id_fkey(slug))
    `
    )
    .eq('reviewer_user_id', user.id)
    .order('created_at', { ascending: false })

  // Ticket 478: null hides Add an Update (the read failed, or no table yet).
  const updates = await updatesForReviews((rows ?? []).filter((r) => r.status === 'published').map((r) => r.id))

  const reviews = (rows ?? []).map((r) => {
    const l = r.listings as {
      name: string
      slug: string
      entity_type: string
      owner_user_id: string | null
      cities: { slug: string } | null
    } | null
    const update = updates?.get(r.id) ?? null
    return {
      id: r.id,
      rating: r.rating,
      title: r.title,
      body: r.body,
      status: r.status,
      rejectionReason: r.rejection_reason,
      createdAt: r.created_at,
      ownerReplied: Boolean(r.owner_response?.trim()),
      listingName: l?.name ?? 'A business',
      listingUrl: l ? buildEntityUrl(l.entity_type, l.cities?.slug ?? null, l.slug) : null,
      update: update && {
        body: update.body,
        status: update.status,
        rejectionReason: update.rejection_reason,
        createdAt: update.created_at,
        ownerReplied: Boolean(update.owner_response?.trim()),
      },
      canUpdate:
        updates !== null && l !== null && l.owner_user_id !== user.id && canWriteUpdate(r.status, update),
    }
  })

  // Ticket 419: the new List template.
  const query = await searchParams
  return <ReviewsView reviews={reviews} show={reviewsShow(query?.show)} sent={query?.sent === 'update'} />
}
