import { redirect } from 'next/navigation'
import type { Metadata } from 'next'

import { createClient } from '@/lib/supabase/server'
import { getRequestUser } from '@/lib/supabase/requestUser'
import { buildEntityUrl } from '@/lib/listings/url'
import { ReviewsView, reviewsShow } from '@/components/signed-in/member/ReviewsView'

export const metadata: Metadata = { title: 'My Reviews' }

export default async function MyReviewsPage({
  searchParams,
}: {
  searchParams?: Promise<{ show?: string | string[] }>
}) {
  const [supabase, user] = await Promise.all([createClient(), getRequestUser()])

  if (!user) redirect('/sign-in?next=/account/reviews')

  const { data: rows } = await supabase
    .from('reviews')
    .select(
      `
      id, rating, title, body, status, rejection_reason, created_at, owner_response,
      listings(name, slug, entity_type, cities!listings_city_id_fkey(slug))
    `
    )
    .eq('reviewer_user_id', user.id)
    .order('created_at', { ascending: false })

  const reviews = (rows ?? []).map((r) => {
    const l = r.listings as {
      name: string
      slug: string
      entity_type: string
      cities: { slug: string } | null
    } | null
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
    }
  })

  // Ticket 419: the new List template.
  const show = reviewsShow((await searchParams)?.show)
  return <ReviewsView reviews={reviews} show={show} />
}
