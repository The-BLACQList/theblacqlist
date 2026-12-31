import { notFound, permanentRedirect } from 'next/navigation'
import { Suspense } from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { ChevronRight } from 'lucide-react'

import { isRetiredCategorySlug, resolveCategorySlug } from '@/lib/categories/retired'
import { readAllRows } from '@/lib/supabase/read-all'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { queryListings, LISTINGS_PAGE_SIZE } from '@/lib/listings/query'
import { pageOpenGraph, pageTwitter } from '@/lib/seo/share'
import { Container } from '@/components/layout/container'
import { DiscoveryGrid } from '@/components/discovery/DiscoveryGrid'
import { HappeningNowStrip } from '@/components/discovery/HappeningNowStrip'

export const revalidate = 86400
export const dynamicParams = true

// ─── Types ────────────────────────────────────────────────────────────────────

interface PageProps {
  params: Promise<{ citySlug: string; entityType: string }>
  searchParams: Promise<{ page?: string }>
}

type CityRow = {
  id: string
  name: string
  slug: string
  states: { name: string; code: string } | null
}

type CategoryRow = {
  id: string
  name: string
  slug: string
  description: string | null
}

// ─── Static Params ────────────────────────────────────────────────────────────

export async function generateStaticParams() {
  // createServiceClient is sync and doesn't need cookies — safe at build time
  const supabase = createServiceClient()

  // Every published page, not the first 500 (ticket 506). A failed read only
  // means nothing is built ahead; the pages still open on request.
  type PairRow = {
    id: string
    cities: { slug: string } | null
    categories: { slug: string } | null
  }
  const { data } = await readAllRows<PairRow>(
    (afterId, limit) =>
      supabase
        .from('listings')
        .select(
          'id, cities!listings_city_id_fkey(slug), categories!listings_category_id_fkey(slug)',
          { count: 'exact' }
        )
        .eq('status', 'published')
        .is('deleted_at', null)
        .not('city_id', 'is', null)
        .gt('id', afterId)
        .order('id', { ascending: true })
        .limit(limit) as unknown as PromiseLike<{
        data: PairRow[] | null
        error: { message: string } | null
        count: number | null
      }>
  )

  const seen = new Set<string>()
  const pairs: { citySlug: string; entityType: string }[] = []

  for (const row of data) {
    const { cities: city, categories: category } = row
    if (!city || !category) continue
    const key = `${city.slug}:${category.slug}`
    if (seen.has(key)) continue
    seen.add(key)
    pairs.push({ citySlug: city.slug, entityType: category.slug })
  }

  return pairs
}

// ─── Data ─────────────────────────────────────────────────────────────────────

async function getCity(slug: string): Promise<CityRow | null> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('cities')
    .select('id, name, slug, states!cities_state_id_fkey(name, code)')
    .eq('slug', slug)
    .eq('is_active', true)
    .maybeSingle()
  return data as CityRow | null
}

// A category ticket 313 retired keeps its old links: they move for good to the
// category it was folded into, page number and all.
function redirectRetired(citySlug: string, entityType: string, page?: string): void {
  if (!isRetiredCategorySlug(entityType)) return
  const query = page ? `?page=${encodeURIComponent(page)}` : ''
  permanentRedirect(`/${citySlug}/${resolveCategorySlug(entityType)}${query}`)
}

async function getCategory(slug: string): Promise<CategoryRow | null> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('categories')
    .select('id, name, slug, description')
    .eq('slug', slug)
    .eq('is_active', true)
    .maybeSingle()
  return data as CategoryRow | null
}

// ─── Metadata ─────────────────────────────────────────────────────────────────

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { citySlug, entityType } = await params
  redirectRetired(citySlug, entityType)
  const [city, category] = await Promise.all([getCity(citySlug), getCategory(entityType)])
  if (!city || !category) return { title: 'Not Found' }

  const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://theblacqlist.com'
  const canonicalUrl = `${BASE_URL}/${citySlug}/${entityType}`
  const locationLabel = city.states ? `${city.name}, ${city.states.code}` : city.name

  // The root template adds " | The BLACQList" (ticket 330: it was here too).
  // Nobody owns a college, so this one category doesn't say Black-owned (ticket 508).
  const colleges = category.slug === 'colleges-universities'
  const title = colleges
    ? `${category.name} in ${locationLabel}`
    : `${category.name} in ${locationLabel}: Black-Owned Businesses`
  const description = colleges
    ? `Find historically Black colleges and universities in ${locationLabel} on The BLACQList.`
    : `Discover Black-owned ${category.name.toLowerCase()} businesses in ${locationLabel}. Browse and support local on The BLACQList.`

  return {
    title,
    description,
    alternates: { canonical: canonicalUrl },
    openGraph: pageOpenGraph({
      title: `${category.name} in ${locationLabel}`,
      description,
      url: canonicalUrl,
    }),
    twitter: pageTwitter({ title, description, url: canonicalUrl }),
  }
}

// ─── Content ──────────────────────────────────────────────────────────────────

async function CategoryContent({
  city,
  category,
  searchParams,
}: {
  city: CityRow
  category: CategoryRow
  searchParams: PageProps['searchParams']
}) {
  const params = await searchParams
  const page = Math.max(1, parseInt(params.page ?? '1', 10))

  const result = await queryListings({ city: city.slug, category: category.slug, page })

  if (result.entities.length === 0 && page === 1) {
    const locationLabel = city.states ? `${city.name}, ${city.states.code}` : city.name
    return (
      <div className="rounded-xl bg-pale-lavender px-8 py-10 text-center space-y-4">
        <p className="font-headline text-xl text-brand-black">
          No {category.name} listings in {city.name} yet
        </p>
        <p className="font-body text-sm text-charcoal leading-relaxed">
          This category is growing. Check back soon, or browse all businesses in {locationLabel}.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
          <Link
            href={`/discover/${city.slug}`}
            className="inline-block rounded-full bg-amber-gold px-5 py-2 font-subhead text-sm font-semibold text-brand-black hover:bg-light-gold transition-colors"
          >
            Browse All in {city.name}
          </Link>
          <Link
            href="/for-business#start"
            className="inline-block rounded-full border border-amber-gold px-5 py-2 font-subhead text-sm font-semibold text-amber hover:bg-amber-gold hover:text-brand-black transition-colors"
          >
            Add Your Business
          </Link>
        </div>
      </div>
    )
  }

  const nextPageUrl =
    result.total > page * LISTINGS_PAGE_SIZE
      ? `/${city.slug}/${category.slug}${page + 1 > 1 ? `?page=${page + 1}` : ''}`
      : undefined

  return (
    <DiscoveryGrid
      entities={result.entities}
      total={result.total}
      nextPageUrl={nextPageUrl}
      currentPage={page}
    />
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default async function CityCategoryPage({ params, searchParams }: PageProps) {
  const { citySlug, entityType } = await params
  if (isRetiredCategorySlug(entityType)) {
    redirectRetired(citySlug, entityType, (await searchParams).page)
  }
  const [city, category] = await Promise.all([getCity(citySlug), getCategory(entityType)])

  if (!city || !category) notFound()

  const locationLabel = city.states ? `${city.name}, ${city.states.code}` : city.name

  return (
    <>
      {/* Page header */}
      <div className="border-b border-charcoal/10 bg-white">
        <Container className="py-5">
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 font-subhead text-xs text-charcoal-soft mb-2"
          >
            <Link href="/" className="hover:text-charcoal transition-colors">
              Home
            </Link>
            <ChevronRight className="size-3" aria-hidden="true" />
            <Link href={`/discover/${city.slug}`} className="hover:text-charcoal transition-colors">
              {locationLabel}
            </Link>
            <ChevronRight className="size-3" aria-hidden="true" />
            <span className="text-brand-black font-semibold">{category.name}</span>
          </nav>

          <h1 className="font-headline text-2xl md:text-3xl text-brand-black">
            {category.name} in {city.name}
          </h1>

          {category.description && (
            <p className="font-body text-sm text-charcoal-soft mt-1 max-w-xl">
              {category.description}
            </p>
          )}
        </Container>
      </div>

      {/* Happening now posts (part F). Renders nothing with the flag off or no posts. */}
      <Suspense fallback={null}>
        <HappeningNowStrip
          cityId={city.id}
          categoryId={category.id}
          placeLabel={`in ${category.name} in ${city.name}`}
        />
      </Suspense>

      {/* Listings */}
      <Container className="py-8">
        <Suspense fallback={<DiscoveryGrid entities={[]} total={0} isLoading />}>
          <CategoryContent city={city} category={category} searchParams={searchParams} />
        </Suspense>
      </Container>
    </>
  )
}
