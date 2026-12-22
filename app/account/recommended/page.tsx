import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Sparkles, ExternalLink } from 'lucide-react'
import type { Metadata } from 'next'

import { createClient } from '@/lib/supabase/server'
import { getRequestUser } from '@/lib/supabase/requestUser'
import { buildEntityUrl } from '@/lib/listings/url'
import { entityLogo } from '@/lib/listings/logo'
import { homeCityFor } from '@/lib/account/homePlace'
import { isFeatureEnabled } from '@/lib/env'
import { ALL_INTERESTS, INTERESTS_METADATA_KEY, readSavedInterests } from '@/lib/onboarding/interests'
import { homeCityFirst, recommendCategoryIds, type CategoryRow } from '@/lib/account/recommend'
import { placeLine } from '@/components/signed-in/member/ActivityView'
import { RecommendedView } from '@/components/signed-in/member/RecommendedView'

export const metadata: Metadata = { title: 'Recommended for You | Account' }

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
    let query = supabase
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
      .limit(homeCityId ? 36 : 12)

    if (savedIds.length > 0) {
      query = query.not('id', 'in', `(${savedIds.join(',')})`)
    }

    const { data } = await query
    recommendations = homeCityFirst((data ?? []) as unknown as ListingRow[], homeCityId, 12)
  }

  // With interests picked, a member with no saves still gets suggestions.
  const hasSaves = savedIds.length > 0 || interests.length > 0
  const subtitle = !hasSaves
    ? 'Based on businesses you save.'
    : recommendations.length === 0
      ? 'No new recommendations right now. Check back later.'
      : interests.length > 0
        ? `${recommendations.length} businesses picked from your interests and saves${homeCityId ? ', near you first' : ''}`
        : `${recommendations.length} businesses you might like`

  // Ticket 419: the new List template, only while FEATURE_SIGNED_IN_REFRESH is on.
  if (isFeatureEnabled('signedInRefresh')) {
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

  return (
    <main>
      <div className="max-w-[960px] mx-auto">

        <h1 className="font-headline text-3xl text-brand-black mb-2">Recommended for You</h1>
        <p className="font-subhead text-sm text-charcoal-soft mb-8">
          {subtitle}
        </p>

        {!hasSaves ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="w-16 h-16 rounded-full bg-white border border-charcoal/10 flex items-center justify-center mb-4">
              <Sparkles className="size-7 text-charcoal-faint" aria-hidden="true" />
            </div>
            <h2 className="font-headline text-xl text-brand-black mb-2">
              Save Businesses to Get Recommendations
            </h2>
            <p className="font-subhead text-sm text-charcoal-soft max-w-xs leading-relaxed">
              When you save businesses you love, we&apos;ll suggest similar ones you might enjoy.
            </p>
            <Link
              href="/discover"
              className="mt-6 inline-flex items-center justify-center h-11 px-6 rounded-full bg-brand-black text-white font-body font-bold text-sm hover:bg-charcoal transition-colors"
            >
              Discover Businesses
            </Link>
          </div>
        ) : recommendations.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="w-16 h-16 rounded-full bg-white border border-charcoal/10 flex items-center justify-center mb-4">
              <Sparkles className="size-7 text-charcoal-faint" aria-hidden="true" />
            </div>
            <h2 className="font-headline text-xl text-brand-black mb-2">
              No New Recommendations Yet
            </h2>
            <p className="font-subhead text-sm text-charcoal-soft max-w-xs leading-relaxed">
              Save more businesses across different categories to broaden your recommendations.
            </p>
            <Link
              href="/discover"
              className="mt-6 inline-flex items-center justify-center h-11 px-6 rounded-full bg-brand-black text-white font-body font-bold text-sm hover:bg-charcoal transition-colors"
            >
              Keep Exploring
            </Link>
          </div>
        ) : (
          <ul className="space-y-3" aria-label="Recommended businesses">
            {recommendations.map((l) => (
              <li
                key={l.id}
                className="bg-white rounded-xl border border-charcoal/10 p-4 flex items-start gap-4"
              >
                <div className="flex-1 min-w-0">
                  <Link
                    href={buildEntityUrl(l.entity_type, l.cities?.slug, l.slug)}
                    className="font-headline text-base text-brand-black hover:text-amber transition-colors line-clamp-1"
                  >
                    {l.name}
                  </Link>
                  {l.tagline && (
                    <p className="font-subhead text-sm text-charcoal-soft mt-0.5 line-clamp-1">
                      {l.tagline}
                    </p>
                  )}
                  {l.cities && (
                    <p className="font-subhead text-xs text-charcoal-faint mt-1">
                      {l.cities.name}
                      {l.cities.states?.code ? `, ${l.cities.states.code}` : ''}
                    </p>
                  )}
                </div>
                {l.listing_details_business?.website_url && (
                  <a
                    href={l.listing_details_business.website_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Visit ${l.name} website`}
                    className="inline-flex items-center justify-center size-9 rounded-full text-charcoal-faint hover:text-charcoal hover:bg-charcoal/5 transition-colors shrink-0"
                  >
                    <ExternalLink className="size-4" aria-hidden="true" />
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  )
}
