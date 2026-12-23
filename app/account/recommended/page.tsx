import { redirect } from 'next/navigation'
import type { Metadata } from 'next'

import { createClient } from '@/lib/supabase/server'
import { getRequestUser } from '@/lib/supabase/requestUser'
import { buildEntityUrl } from '@/lib/listings/url'
import { entityLogo } from '@/lib/listings/logo'
import { homeCityFor } from '@/lib/account/homePlace'
import { isFeatureEnabled } from '@/lib/env'
import { ALL_INTERESTS, INTERESTS_METADATA_KEY, readSavedInterests } from '@/lib/onboarding/interests'
import { joinHomeCity, recommendCategoryIds, type CategoryRow } from '@/lib/account/recommend'
import { placeLine } from '@/components/signed-in/member/ActivityView'
import { RecommendedView } from '@/components/signed-in/member/RecommendedView'

export const metadata: Metadata = { title: 'Recommended for You | Account' }

/** How many places the page shows. */
const SHOWN = 12

export default async function RecommendedPage() {
  const [supabase, user] = await Promise.all([createClient(), getRequestUser()])

  if (!user) redirect('/sign-in?next=/account/recommended')

  // Get saved listing IDs and their categories
  const { data: saves } = await supabase
    .from('saves')
    .select('listing_id, listings!inner(category_id)')
    .eq('user_id', user.id)
    .is('listings.deleted_at', null)

  const savedIds = (saves ?? []).map((s) => s.listing_id).filter(Boolean)
  const savedCategoryIds = [
    ...new Set(
      (saves ?? [])
        .map((s) => (s.listings as { category_id: string } | null)?.category_id)
        .filter((id): id is string => !!id)
    ),
  ]

  // Ticket 362: the interests picked at sign-up and the home city count too.
  // Behind accountHome since 379. Flag off, it is saved categories only.
  const useAccountHome = isFeatureEnabled('accountHome')
  const interests = useAccountHome
    ? readSavedInterests(user.user_metadata?.[INTERESTS_METADATA_KEY], ALL_INTERESTS.length).map((i) => i.slug)
    : []
  let homeCityId: string | null = null
  let categoryIds = savedCategoryIds
  if (useAccountHome) {
    // Ticket 380: city_id, else the nearest active city to the saved place.
    const [home, categoriesRead] = await Promise.all([
      homeCityFor(supabase, user.id),
      interests.length > 0
        ? supabase.from('categories').select('id, slug, parent_id').eq('is_active', true)
        : Promise.resolve({ data: [] as CategoryRow[], error: null }),
    ])
    homeCityId = home.city?.id ?? null
    categoryIds = recommendCategoryIds(
      savedCategoryIds,
      interests,
      categoriesRead.error ? [] : ((categoriesRead.data ?? []) as CategoryRow[])
    )
  }

  type ListingRow = {
    id: string
    city_id: string | null
    name: string
    slug: string
    tagline: string | null
    entity_type: string
    trust_tier: string
    logo_path: string | null
    cities: { name: string; slug: string; states: { code: string } | null } | null
    listing_details_business: { website_url: string | null } | null
  }

  let recommendations: ListingRow[] = []
  if (categoryIds.length > 0) {
    const top = () => {
      const q = supabase
        .from('listings')
        .select(
          `
        id, city_id, name, slug, tagline, entity_type, trust_tier, logo_path,
        cities!listings_city_id_fkey(name, slug, states!cities_state_id_fkey(code)),
        listing_details_business(website_url)
      `
        )
        .in('category_id', categoryIds)
        .eq('status', 'published')
        .is('deleted_at', null)
        .order('save_count', { ascending: false })
        .limit(SHOWN)
      return savedIds.length > 0 ? q.not('id', 'in', `(${savedIds.join(',')})`) : q
    }

    // Ticket 473: the home city is read on its own, so its places lead even
    // when none of them is among the most saved nationwide.
    const [home, everywhere] = await Promise.all([
      homeCityId ? top().eq('city_id', homeCityId) : Promise.resolve({ data: [] }),
      top(),
    ])
    recommendations = joinHomeCity(
      (home.data ?? []) as unknown as ListingRow[],
      (everywhere.data ?? []) as unknown as ListingRow[],
      homeCityId,
      SHOWN
    )
  }

  // With interests picked, a member with no saves still gets suggestions.
  const hasSaves = savedIds.length > 0 || interests.length > 0

  // Ticket 419: the new List template.
  return (
    <RecommendedView
      hasBasis={hasSaves}
      fromInterests={interests.length > 0}
      nearYou={Boolean(homeCityId)}
      places={recommendations.map((l) => ({
        id: l.id,
        name: l.name,
        href: buildEntityUrl(l.entity_type, l.cities?.slug, l.slug),
        tagline: l.tagline,
        place: placeLine(l.cities),
        logo: entityLogo(l),
      }))}
    />
  )
}
