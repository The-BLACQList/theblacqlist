import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getOwnerSession } from '@/lib/dashboard/guard'
import { buildEntityUrl } from '@/lib/listings/url'
import { loadOpenClaims, openClaimNames } from '@/lib/jobs/postingReadiness'
import { PagesView, type OwnerPageRow } from '@/components/signed-in/owner/PagesView'

export default async function DashboardPagesPage() {
  const owner = await getOwnerSession()
  if (!owner) redirect('/sign-in?next=/dashboard/pages')
  const supabase = await createClient()

  const { data: listings } = await supabase
    .from('listings')
    .select(
      'id, name, slug, status, entity_type, trust_tier, last_edited_by_owner_at, cities(slug, name)'
    )
    .eq('owner_user_id', owner.user.id)
    .is('deleted_at', null)
    .order('created_at', { ascending: true })
  // Ticket 374: with no page yet, a claim being checked shows instead.
  const claimsInReview =
    !listings || listings.length === 0
      ? openClaimNames(await loadOpenClaims(supabase, owner.user.id))
      : []

  // Ticket 422: the List template.
  const pages: OwnerPageRow[] = (listings ?? []).map((listing) => {
    const city = listing.cities as { slug: string; name: string } | null
    return {
      id: listing.id,
      name: listing.name,
      status: listing.status,
      city: city?.name ?? null,
      publicUrl: buildEntityUrl(listing.entity_type, city?.slug, listing.slug),
      savedAt: listing.last_edited_by_owner_at,
    }
  })
  return <PagesView pages={pages} claimsInReview={claimsInReview} />
}
