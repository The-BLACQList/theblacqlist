import type { Metadata } from 'next'

import { createClient, createServiceClient } from '@/lib/supabase/server'
import { communityTotals } from '@/lib/spend/aggregate-privacy'
import { closeUpLinesFor } from '@/lib/spend/collective-closeup'
import { readCountedSpend } from '@/lib/spend/counted-spend'
import { readAllRows } from '@/lib/supabase/read-all'
import { NESTED_SELECT, mapRow, type RawRow } from '@/lib/listings/query'
import { attachLevels } from '@/lib/listings/levelRows'
import { buildEntityUrl } from '@/lib/listings/url'
import { resolveCoverImage } from '@/lib/listings/coverImage'
import { resolveEditorialCover } from '@/lib/editorial/cover'
import { homeCategoryTiles, homeDoorCounts } from '@/lib/listings/homeDoors'
import { HomeHero } from '@/components/home/HomeHero'
import { HomeTriptych } from '@/components/home/HomeTriptych'
import { HomeMapBand } from '@/components/home/HomeMapBand'
import {
  TheAvenues,
  BRICK_DOOR_VALUES,
  PRODUCTS_DOOR_VALUES,
  type AvenueCounts,
} from '@/components/home/TheAvenues'
import { HomeCategories, type CategoryTile } from '@/components/home/HomeCategories'
import { FreshFinds } from '@/components/home/FreshFinds'
import { MicrositeShowcase } from '@/components/home/MicrositeShowcase'
import type { ShowcaseItem } from '@/components/home/ShowcaseCarousel'
import { ImpactBand } from '@/components/home/ImpactBand'
import { isCovered } from '@/lib/features/covered'
import { isFeatureEnabled } from '@/lib/env'
import { countOpenRoles } from '@/lib/listings/jobs'
import { withJobsCount } from '@/lib/listings/jobEntryPoints'
import { BlacqlightFeature, type FeaturedArticle } from '@/components/home/BlacqlightFeature'
import { EditorialRail, type RailArticle, type RailGuide } from '@/components/home/EditorialRail'
import { OwnerCta } from '@/components/home/OwnerCta'
import { Reveal } from '@/components/motion/Reveal'
import { pageOpenGraph } from '@/lib/seo/share'

export const revalidate = 1800

export const metadata: Metadata = {
  // The root template does not apply to the page in its own folder, so the
  // brand stays in this title.
  title: 'Find & Be Found. | The BLACQList',
  description:
    'The national directory for Black-owned businesses. Built by community, powered by culture. Discover, support, and connect across every city.',
  // The root share card no longer carries a url (ticket 330), so the home page
  // sets its own.
  openGraph: pageOpenGraph({
    title: 'The BLACQList: Discover Black-Owned Businesses',
    description: 'Find, save, and support Black-owned businesses near you.',
    url: '/',
  }),
}

interface ShowcaseRaw {
  id: string
  name: string
  slug: string
  entity_type: string
  tagline: string | null
  cover_image_path: string | null
  categories: { name: string } | null
  cities: { slug: string } | null
  services: Array<{ name: string; price_display: string | null; display_order: number }>
}

export default async function HomePage() {
  const supabase = await createClient()
  const service = createServiceClient()

  const [
    categoriesRes,
    listingFacetRes,
    freshRes,
    showcaseRes,
    spendRes,
    articlesRes,
    guidesRes,
    guideSectionsRes,
  ] = await Promise.all([
    // The whole tree, not just parents: a parent tile counts its subcategories,
    // and the Professionals / Creatives avenues expand through children too.
    supabase
      .from('categories')
      .select('id, name, slug, parent_id, is_active')
      .order('display_order'),
    // Every published page, read page by page (ticket 375): a plain select
    // stops at the API's 1,000-row cap without saying so, and the door and
    // tile counts would quietly come up short.
    readAllRows((afterId, limit) =>
      supabase
        .from('listings')
        .select('id, category_id, entity_type, location_type', { count: 'exact' })
        .eq('status', 'published')
        .eq('discover_hold', false)
        .is('deleted_at', null)
        .gt('id', afterId)
        .order('id', { ascending: true })
        .limit(limit)
    ),
    // Fresh Finds: newest first, no tier or is_featured gating. `published_at`
    // is nullable, so `created_at` (NOT NULL DEFAULT now()) is the tiebreak
    // floor — same definition of "newest" the search RPC already uses.
    supabase
      .from('listings')
      .select(NESTED_SELECT)
      .eq('status', 'published')
      .eq('discover_hold', false)
      .is('deleted_at', null)
      .order('published_at', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false })
      .limit(15),
    supabase
      .from('listings')
      .select(
        'id, name, slug, entity_type, tagline, cover_image_path, categories!listings_category_id_fkey(name), cities!listings_city_id_fkey(slug), services(name, price_display, display_order)'
      )
      .eq('status', 'published')
      .eq('discover_hold', false)
      .is('deleted_at', null)
      .order('is_featured', { ascending: false })
      .order('save_count', { ascending: false })
      .limit(12),
    readCountedSpend(service),
    // Editorial: the newest article anchors the `BlacqlightFeature` hero and
    // the rest fall into the rail beneath it, so this needs the hero's one
    // row plus a rail's worth. Both editorial tables carry a
    // `(status, published_at DESC)` index from the foundation migration.
    supabase
      .from('editorial_articles')
      .select('title, slug, subtitle, author_name, published_at, tags, cover_image_path')
      .eq('status', 'published')
      .order('published_at', { ascending: false })
      .limit(5),
    supabase
      .from('guides')
      .select('id, title, slug, subtitle, city, cover_image_path')
      .eq('status', 'published')
      .order('published_at', { ascending: false })
      .limit(4),
    // Section counts for the guide cards. Unscoped by guide id on purpose:
    // keeping it in this batch costs no extra round trip, where an `.in()`
    // scoped to the four guides above would have to wait for them. It is a
    // single narrow column off a small table, and the page caches for 30
    // minutes. Revisit if `guide_sections` ever grows large.
    supabase.from('guide_sections').select('guide_id'),
  ])

  const categoryNodes = categoriesRes.data ?? []
  const facetRows = listingFacetRes.data ?? []
  // Every door and category tile is counted the way the page behind it
  // searches (lib/listings/homeDoors.ts), so the number and the click agree.
  const doorCounts = homeDoorCounts(facetRows, categoryNodes, {
    brick: BRICK_DOOR_VALUES,
    products: PRODUCTS_DOOR_VALUES,
  })
  // Jobs tile (ticket 154): the count is read only when Jobs is open, and a failed
  // read becomes null ("Find your next role") rather than a false zero.
  const jobsOpen = isFeatureEnabled('jobsOpen')
  const openRoles = jobsOpen ? await countOpenRoles(supabase).catch(() => null) : null
  const avenueCounts: AvenueCounts = withJobsCount({
    // Each door's number matches the page it links to, which is the only
    // thing a door has ever claimed.
    ...doorCounts,
  }, jobsOpen, openRoles)
  // A group tile counts what its ?category= link shows: the group and its
  // subcategories, on the tab the link opens.
  const categories: CategoryTile[] = homeCategoryTiles(facetRows, categoryNodes)

  const freshFinds = ((freshRes.data ?? []) as unknown as RawRow[]).map(mapRow)
  await attachLevels(supabase, freshFinds)

  // Showcase carousel: real pages, preferring distinct entity types with covers
  const showcaseRaw = (showcaseRes.data ?? []) as unknown as ShowcaseRaw[]
  const withCover = showcaseRaw.filter((l) => l.cover_image_path)
  const pool = withCover.length >= 3 ? withCover : showcaseRaw
  const seenTypes = new Set<string>()
  const picked: ShowcaseRaw[] = []
  for (const listing of pool) {
    if (!seenTypes.has(listing.entity_type)) {
      picked.push(listing)
      seenTypes.add(listing.entity_type)
    }
    if (picked.length === 3) break
  }
  for (const listing of pool) {
    if (picked.length >= 3) break
    if (!picked.includes(listing)) picked.push(listing)
  }
  const showcaseItems: ShowcaseItem[] = picked.map((l) => ({
    id: l.id,
    name: l.name,
    href: buildEntityUrl(l.entity_type, l.cities?.slug, l.slug),
    categoryName: l.categories?.name ?? null,
    coverSrc: resolveCoverImage(l.cover_image_path, l.entity_type, l.id).src,
    offerings: [...(l.services ?? [])]
      .sort((a, b) => a.display_order - b.display_order)
      .slice(0, 2)
      .map((s) => ({ name: s.name, price: s.price_display })),
    tagline: l.tagline ?? '',
  }))

  const collectiveSoon = isCovered('collective')
  // Null until enough receipts and people are counted site-wide (tickets 286, 493).
  const communityTotal = communityTotals(spendRes.data)

  // The newest article anchors the hero; everything after it falls into the rail.
  const articleRows = articlesRes.data ?? []
  const featured = articleRows[0]
  const article: FeaturedArticle | null = featured
    ? {
        title: featured.title,
        slug: featured.slug,
        subtitle: featured.subtitle,
        authorName: featured.author_name,
        publishedAt: featured.published_at,
        coverSrc: resolveEditorialCover(featured.cover_image_path),
      }
    : null

  const railArticles: RailArticle[] = articleRows.slice(1).map((a) => ({
    title: a.title,
    slug: a.slug,
    subtitle: a.subtitle,
    authorName: a.author_name,
    publishedAt: a.published_at,
    tags: a.tags,
    coverSrc: resolveEditorialCover(a.cover_image_path),
  }))

  // Same `sectionMap` shape `app/(public)/guides/(index)/page.tsx` builds — one pass
  // over the id column rather than a count query per guide.
  const sectionCounts = new Map<string, number>()
  for (const row of guideSectionsRes.data ?? []) {
    sectionCounts.set(row.guide_id, (sectionCounts.get(row.guide_id) ?? 0) + 1)
  }
  const railGuides: RailGuide[] = (guidesRes.data ?? []).map((g) => ({
    id: g.id,
    title: g.title,
    slug: g.slug,
    subtitle: g.subtitle,
    city: g.city,
    sectionCount: sectionCounts.get(g.id) ?? 0,
    coverSrc: resolveEditorialCover(g.cover_image_path),
  }))

  return (
    <main className="min-h-screen bg-white">
      <HomeHero aiGuide={isFeatureEnabled('aiGuide')} assistant={isFeatureEnabled('aiAssistant')} />
      <Reveal>
        <TheAvenues counts={avenueCounts} />
      </Reveal>
      <Reveal>
        <HomeTriptych />
      </Reveal>
      <Reveal>
        <HomeCategories categories={categories} />
      </Reveal>
      <Reveal>
        <HomeMapBand />
      </Reveal>
      <Reveal>
        <FreshFinds entities={freshFinds} />
      </Reveal>
      <Reveal>
        <ImpactBand
          totals={communityTotal}
          artLines={closeUpLinesFor(spendRes.data)}
          covered={collectiveSoon}
        />
      </Reveal>
      <Reveal>
        <MicrositeShowcase items={showcaseItems} />
      </Reveal>
      <Reveal>
        <BlacqlightFeature article={article} />
      </Reveal>
      <Reveal>
        <EditorialRail articles={railArticles} guides={railGuides} />
      </Reveal>
      <Reveal>
        <OwnerCta />
      </Reveal>
    </main>
  )
}
