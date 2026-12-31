import type { MetadataRoute } from 'next'
import { createClient } from '@/lib/supabase/server'
import { readAllRows } from '@/lib/supabase/read-all'
import { buildEntityUrl } from '@/lib/listings/url'
import { isCovered } from '@/lib/features/covered'
import { matchSoonFeature } from '@/lib/features/opening-soon'

const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://theblacqlist.com'

export const revalidate = 3600

type ListingRow = {
  id: string
  slug: string
  entity_type: string
  updated_at: string | null
  cities: { slug: string } | null
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const supabase = await createClient()

  // Every published listing's slug and city. Read page by page: one request
  // stops at 1,000 rows and says nothing (ticket 506).
  const { data: listings, error: listingsError } = await readAllRows<ListingRow>(
    (afterId, limit) =>
      supabase
        .from('listings')
        .select('id, slug, entity_type, updated_at, cities!listings_city_id_fkey(slug)', {
          count: 'exact',
        })
        .eq('status', 'published')
        .is('deleted_at', null)
        // Owners can hide a page from search engines (ticket 126).
        .eq('noindex', false)
        .gt('id', afterId)
        .order('id', { ascending: true })
        .limit(limit) as unknown as PromiseLike<{
        data: ListingRow[] | null
        error: { message: string } | null
        count: number | null
      }>
  )
  // An error tells crawlers to come back. A sitemap without the listings would
  // tell them every page is gone.
  if (listingsError) throw new Error(`Sitemap listings read failed: ${listingsError.message}`)

  // Fetch all active cities
  const { data: cities } = await supabase
    .from('cities')
    .select('slug, updated_at')
    .eq('is_active', true)

  // Fetch all active collections
  const { data: collections } = await supabase
    .from('collections')
    .select('slug, updated_at')
    .eq('is_active', true)

  const now = new Date().toISOString()

  // Static public routes
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: BASE_URL, lastModified: now, changeFrequency: 'daily', priority: 1.0 },
    { url: `${BASE_URL}/discover`, lastModified: now, changeFrequency: 'hourly', priority: 0.9 },
    { url: `${BASE_URL}/search`, lastModified: now, changeFrequency: 'hourly', priority: 0.8 },
    { url: `${BASE_URL}/collections`, lastModified: now, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${BASE_URL}/blacqlight`, lastModified: now, changeFrequency: 'weekly', priority: 0.7 },
    // The marketplace was missing from the sitemap entirely — four live public
    // indexes that no crawler was being pointed at. Individual product, service,
    // and storefront URLs are still absent; adding them needs the same
    // slug-enumeration treatment the listing loop below does, which is a separate
    // piece of work, not a line in this array.
    {
      url: `${BASE_URL}/marketplace`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/marketplace/products`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.7,
    },
    {
      url: `${BASE_URL}/marketplace/services`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.7,
    },
    { url: `${BASE_URL}/vendors`, lastModified: now, changeFrequency: 'daily', priority: 0.7 },
    { url: `${BASE_URL}/flow-map`, lastModified: now, changeFrequency: 'daily', priority: 0.6 },
    {
      url: `${BASE_URL}/for-business`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.6,
    },
    { url: `${BASE_URL}/about`, lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${BASE_URL}/privacy`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${BASE_URL}/terms`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${BASE_URL}/cookies`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${BASE_URL}/guidelines`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
    {
      url: `${BASE_URL}/how-ranking-works`,
      lastModified: now,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
  ]

  // City landing pages
  const cityRoutes: MetadataRoute.Sitemap = (cities ?? []).map((city) => ({
    url: `${BASE_URL}/discover/${city.slug}`,
    lastModified: city.updated_at ?? now,
    changeFrequency: 'daily' as const,
    priority: 0.8,
  }))

  // Entity pages (all types)
  const listingRoutes: MetadataRoute.Sitemap = listings.map((l) => ({
    url: `${BASE_URL}${buildEntityUrl(l.entity_type, l.cities?.slug, l.slug)}`,
    lastModified: l.updated_at ?? now,
    changeFrequency: 'weekly' as const,
    priority: 0.7,
  }))

  // Collection pages
  const collectionRoutes: MetadataRoute.Sitemap = (collections ?? []).map((c) => ({
    url: `${BASE_URL}/collections/${c.slug}`,
    lastModified: c.updated_at ?? now,
    changeFrequency: 'weekly' as const,
    priority: 0.6,
  }))

  // Covered features (ticket 122) render a noindex cover, so don't point
  // crawlers at them. They come back on their own once the flag is on.
  return [...staticRoutes, ...cityRoutes, ...listingRoutes, ...collectionRoutes].filter(
    (entry) => {
      const match = matchSoonFeature(new URL(entry.url).pathname)
      return !match || !isCovered(match.feature)
    }
  )
}
