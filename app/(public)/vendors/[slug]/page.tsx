import { cache } from 'react'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowLeft, ChevronRight, MapPin, Package, Palmtree, RotateCcw, Store, Truck } from 'lucide-react'

import { createServiceClient } from '@/lib/supabase/server'
import { sellsPublicly } from '@/lib/marketplace/visibility'
import { vacationNote } from '@/lib/marketplace/shopSettings'
import { sellerItem } from '@/lib/marketplace/shopItem'
import { resolveMediaPath, resolveRemoteImage } from '@/lib/listings/coverImage'
import { entityLogo } from '@/lib/listings/logo'
import {
  isShopSelling,
  PURCHASABLE_PRODUCTS_VIEW,
  type PurchasableNonNull,
} from '@/lib/marketplace/purchasable'
import { SHOP_GRID_CLASS, ShopItemCard } from '@/components/marketplace/home/ShopItemCard'
import { ServiceCard } from '@/components/marketplace/ServiceCard'
import { itemCountLabel } from '@/components/marketplace/home/ShopTileCard'
import { STOREFRONT_COPY as COPY } from '@/components/marketplace/storefront/copy'
import { ShareShopButton } from '@/components/marketplace/storefront/ShareShopButton'
import {
  cleanSort,
  sectionsByDepartment,
  shopPolicies,
  sortHref,
  sortRows,
  STOREFRONT_SORTS,
  type PolicyLine,
  type StorefrontSort,
} from '@/lib/marketplace/storefront'

interface Props {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ sort?: string | string[] }>
}

// A "storefront" is not strictly entity_type = 'vendor'. createProduct.ts and
// createService.ts attach marketplace rows to ANY listing the caller owns, and
// product/service pages link "Sold by" to /vendors/<owner slug> regardless of
// the owner's entity_type. So the resolution rule is: the listing is
// vendor-typed OR it actually sells something. Everything else — which before
// this filter meant every published listing on the site — is notFound().
// cache() dedupes the queries between generateMetadata and the page render.
const getStorefront = cache(async (slug: string) => {
  const serviceClient = createServiceClient()

  const { data: listing } = await serviceClient
    .from('listings')
    .select(
      'id, name, slug, tagline, trust_tier, entity_type, tier, logo_path, cover_image_path, cities(name, states(code)), categories(name)'
    )
    .eq('slug', slug)
    .eq('status', 'published')
    .is('deleted_at', null)
    .maybeSingle()

  if (!listing) return null

  // Ticket 105: a page below Growth keeps its products and services, hidden
  // here until it is on Growth or Premium again (lib/marketplace/visibility.ts).
  const sells = sellsPublicly(listing.tier)
  const none = Promise.resolve({ data: [] as never[] })

  const [{ data: productRows }, { data: serviceRows }, { data: shop }, { data: profiles }] = await Promise.all([
    // Ticket 221: products show only while they can be bought now, and not at
    // all until the cart is on (lib/marketplace/purchasable.ts).
    !sells || !isShopSelling()
      ? none
      : serviceClient
          .from(PURCHASABLE_PRODUCTS_VIEW)
          .select(
            'id, name, global_slug, department, description, min_price_cents, compare_at_price_cents, price_display_text, cover_image_url, shipping_options, product_kind, created_at, listing_id'
          )
          .eq('listing_id', listing.id)
          .order('created_at', { ascending: false })
          .limit(STOREFRONT_ITEMS)
          .overrideTypes<PurchasableNonNull[]>(),
    !sells
      ? none
      : serviceClient
          .from('marketplace_services')
          .select(
            'id, name, global_slug, description, starting_price_cents, price_display_text, duration_text, delivery_mode, booking_url, cover_image_url, listing_id'
          )
          .eq('listing_id', listing.id)
          .eq('status', 'active')
          .order('created_at', { ascending: false })
          .limit(24),
    // Shop round 2, 2e: About This Shop and Vacation Mode from Shop Settings.
    serviceClient
      .from('seller_accounts')
      .select('shop_about, vacation_mode, vacation_note, return_policy, return_note')
      .eq('listing_id', listing.id)
      .maybeSingle(),
    // Track 3c: Shop Policies reads the default shipping profile.
    !sells
      ? none
      : serviceClient
          .from('shipping_profiles')
          .select('base_cents, free_over_cents, processing_days_min, processing_days_max, is_default')
          .eq('listing_id', listing.id)
          .order('is_default', { ascending: false })
          .order('created_at', { ascending: true })
          .limit(1),
  ])

  const products = (productRows ?? []).map((p) => ({ ...p, price_cents: p.min_price_cents }))
  const services = serviceRows ?? []

  // Away shops keep their storefront: shoppers who follow a link read the note.
  const away = sells && shop?.vacation_mode ? vacationNote(shop.vacation_note) : null
  const about = sells ? shop?.shop_about?.trim() || null : null

  if (listing.entity_type !== 'vendor' && products.length === 0 && services.length === 0 && !away) {
    return null
  }

  const returnPolicy = sells ? (shop?.return_policy ?? null) : null
  const returnNote = sells ? (shop?.return_note ?? null) : null
  const profile = profiles?.[0] ?? null

  return { listing, products, services, away, about, returnPolicy, returnNote, profile }
})

/** The most a storefront lists at once. */
const STOREFRONT_ITEMS = 60

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const storefront = await getStorefront(slug)

  if (!storefront) return { title: 'Vendor | Shop' }

  const { listing } = storefront
  return {
    title: `${listing.name} | Shop`,
    description:
      listing.tagline ?? `Shop products and services from ${listing.name} on The BLACQList.`,
  }
}

export const revalidate = 1800

const POLICY_ICONS: Record<PolicyLine['kind'], typeof Truck> = { shipping: Truck, returns: RotateCcw, pickup: Store }

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber'

function SortPills({ slug, sort }: { slug: string; sort: StorefrontSort }) {
  return (
    <nav aria-label={COPY.sortBy} className="flex gap-2 overflow-x-auto pb-1" data-testid="storefront-sort">
      {STOREFRONT_SORTS.map((o) => (
        <Link
          key={o.key}
          href={sortHref(slug, o.key)}
          scroll={false}
          aria-current={o.key === sort ? 'true' : undefined}
          className={`inline-flex min-h-[40px] shrink-0 items-center rounded-full px-4 font-body text-sm font-semibold ${
            o.key === sort ? 'bg-brand-black text-white' : 'bg-white text-charcoal ring-1 ring-charcoal/15 hover:ring-charcoal/40'
          } ${focusRing}`}
        >
          {o.label}
        </Link>
      ))}
    </nav>
  )
}

export default async function VendorStorefrontPage({ params, searchParams }: Props) {
  const [{ slug }, query] = await Promise.all([params, searchParams])
  const storefront = await getStorefront(slug)

  if (!storefront) notFound()

  const sort = cleanSort(query.sort)
  const { listing, away, about } = storefront
  const logo = entityLogo(listing)
  const bannerSrc = resolveMediaPath(listing.cover_image_path)
  const banner = bannerSrc
    ? /^https?:\/\//i.test(listing.cover_image_path ?? '')
      ? resolveRemoteImage(bannerSrc)
      : { src: bannerSrc, unoptimized: false }
    : null

  // `cities` has no state_abbr column — it carries state_id and joins out to
  // states.code. Asking PostgREST for cities(name, state_abbr) errored the whole
  // select, so `listing` came back null and notFound() fired above for every
  // vendor. Shape and mapping mirror lib/listings/query.ts:95-103.
  type CityRef = { name: string; states: { code: string } | null } | null
  type CategoryRef = { name: string } | null
  const cityRef = listing.cities as CityRef
  const city = cityRef ? { name: cityRef.name, state_abbr: cityRef.states?.code ?? '' } : null
  const category = listing.categories as CategoryRef

  // Track 3: the one Shop card, with this shop's name and city. Track 3c:
  // sorted, then in sections by department when the shop sells in more than one.
  const products = sortRows(storefront.products, sort).map((p) => sellerItem(p, { name: listing.name, city: city?.name ?? null }))
  const sections = sectionsByDepartment(products)

  const services = storefront.services.map((s) => ({
    ...s,
    vendor_name: undefined,
    vendor_slug: undefined,
  }))

  const hasProducts = products.length > 0
  const hasServices = services.length > 0
  const policies = shopPolicies({
    ships: storefront.products.some((p) => p.shipping_options === 'shipping' || p.shipping_options === 'both'),
    pickup: storefront.products.some((p) => p.shipping_options === 'pickup' || p.shipping_options === 'both'),
    city: city?.name ?? null,
    profile: storefront.profile,
    returnPolicy: hasProducts ? storefront.returnPolicy : null,
    returnNote: storefront.returnNote,
  })

  return (
    <div className="min-h-screen bg-cream">
      {/* Banner: the shop's own, else a warm band so the logo still sits on something. */}
      <div className="relative h-32 w-full overflow-hidden bg-[#ebe6e0] sm:h-44 md:h-64" data-testid={banner ? 'storefront-banner' : undefined}>
        {banner && <Image src={banner.src} alt="" fill priority sizes="100vw" className="object-cover" unoptimized={banner.unoptimized} />}
      </div>

      <header className="border-b border-charcoal/10 bg-white">
        <div className="mx-auto max-w-7xl px-4 pb-6 md:px-6 lg:px-8">
          <div className="relative -mt-10 size-20 overflow-hidden rounded-2xl bg-white shadow-sm ring-4 ring-white md:-mt-14 md:size-28">
            {logo ? (
              <Image
                src={logo.src}
                alt={logo.alt}
                fill
                sizes="112px"
                unoptimized={logo.unoptimized}
                className="object-contain"
                data-testid="storefront-logo"
              />
            ) : (
              <span aria-hidden="true" className="flex h-full w-full items-center justify-center bg-brand-black font-headline text-3xl text-gold md:text-4xl">
                {listing.name.slice(0, 1).toUpperCase()}
              </span>
            )}
          </div>

          <nav aria-label={COPY.crumbs} className="mt-4">
            <ol className="flex min-w-0 items-center gap-1.5 font-body text-[13px]">
              <li className="shrink-0">
                <Link href="/marketplace" className={`rounded-sm text-charcoal-soft hover:text-brand-black ${focusRing}`}>
                  {COPY.shop}
                </Link>
              </li>
              <li className="flex min-w-0 items-center gap-1.5">
                <ChevronRight className="size-3.5 shrink-0 text-charcoal/30" aria-hidden="true" />
                <span aria-current="page" className="truncate text-charcoal">
                  {listing.name}
                </span>
              </li>
            </ol>
          </nav>

          <div className="mt-2 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="min-w-0">
              <h1 className="font-headline text-3xl leading-tight text-brand-black md:text-5xl">{listing.name}</h1>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 font-body text-sm text-charcoal-soft">
                {category && <span>{category.name}</span>}
                {city && (
                  <span className="flex items-center gap-1">
                    <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                    {city.name}, {city.state_abbr}
                  </span>
                )}
                {hasProducts && <span className="tabular-nums">{itemCountLabel(products.length)}</span>}
                {listing.trust_tier === 'verified' && (
                  <span className="rounded-full bg-green-100 px-2 py-0.5 font-subhead text-xs font-semibold text-green-700">Verified</span>
                )}
              </div>
              {listing.tagline && <p className="mt-3 max-w-2xl font-body text-base leading-relaxed text-charcoal">{listing.tagline}</p>}
            </div>
            <ShareShopButton name={listing.name} />
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl space-y-14 px-4 py-10 md:px-6 lg:px-8">
        {away && (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-gold/60 bg-amber-50 p-5" role="status" data-testid="storefront-away">
            <Palmtree className="mt-0.5 size-5 shrink-0 text-amber" aria-hidden="true" />
            <div>
              <p className="font-subhead text-sm font-bold text-brand-black">{COPY.awayTitle}</p>
              <p className="mt-0.5 font-body text-sm text-charcoal">{away}</p>
            </div>
          </div>
        )}

        {hasProducts && (
          <section aria-labelledby="vendor-products-heading" data-testid="storefront-products">
            <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <h2 id="vendor-products-heading" className="flex items-baseline gap-2 font-headline text-2xl text-brand-black">
                {COPY.products}
                <span className="font-body text-sm text-charcoal-soft tabular-nums">{products.length}</span>
              </h2>
              {products.length > 1 && <SortPills slug={listing.slug} sort={sort} />}
            </div>
            {sections.length > 1 ? (
              <div className="space-y-10">
                {sections.map((section) => (
                  <section key={section.department ?? 'other'} aria-label={section.title} data-testid="storefront-section">
                    <h3 className="mb-4 font-subhead text-base font-bold text-brand-black">
                      {section.title} <span className="font-body text-sm font-normal text-charcoal-soft tabular-nums">{section.items.length}</span>
                    </h3>
                    <div className={SHOP_GRID_CLASS}>
                      {section.items.map((item) => (
                        <ShopItemCard key={item.id} item={item} />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            ) : (
              <div className={SHOP_GRID_CLASS}>
                {products.map((item) => (
                  <ShopItemCard key={item.id} item={item} />
                ))}
              </div>
            )}
          </section>
        )}

        {hasServices && (
          <section aria-labelledby="vendor-services-heading">
            <h2 id="vendor-services-heading" className="mb-6 flex items-baseline gap-2 font-headline text-2xl text-brand-black">
              {COPY.services}
              <span className="font-body text-sm text-charcoal-soft tabular-nums">{services.length}</span>
            </h2>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {services.map((s) => (
                <ServiceCard key={s.id} service={s} showVendor={false} />
              ))}
            </div>
          </section>
        )}

        {!hasProducts && !hasServices && !away && (
          <div className="rounded-2xl bg-white py-20 text-center ring-1 ring-charcoal/10">
            <Package className="mx-auto mb-4 size-12 text-charcoal/20" aria-hidden="true" />
            <p className="font-headline text-xl text-brand-black">{COPY.emptyTitle}</p>
            <p className="mx-auto mt-2 max-w-xs font-body text-sm text-charcoal-soft">{COPY.emptyBody(listing.name)}</p>
          </div>
        )}

        {(about || policies.length > 0) && (
          <div className="grid gap-5 md:grid-cols-2">
            {about && (
              <section aria-labelledby="vendor-about-heading" className="rounded-2xl bg-white p-6 ring-1 ring-charcoal/10 md:p-8" data-testid="storefront-about">
                <h2 id="vendor-about-heading" className="font-headline text-xl text-brand-black">
                  {COPY.about}
                </h2>
                <p className="mt-3 whitespace-pre-line font-body text-sm leading-relaxed text-charcoal md:text-base">{about}</p>
              </section>
            )}
            {policies.length > 0 && (
              <section aria-labelledby="vendor-policies-heading" className="rounded-2xl bg-white p-6 ring-1 ring-charcoal/10 md:p-8" data-testid="storefront-policies">
                <h2 id="vendor-policies-heading" className="font-headline text-xl text-brand-black">
                  {COPY.policies}
                </h2>
                <ul className="mt-4 space-y-4">
                  {policies.map((p) => {
                    const Icon = POLICY_ICONS[p.kind]
                    return (
                      <li key={p.kind} className="flex items-start gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#f3f1ec]">
                          <Icon className="size-4 text-brand-black" aria-hidden="true" />
                        </span>
                        <div className="font-body text-sm text-charcoal">
                          <p className="font-subhead font-bold text-brand-black">{p.title}</p>
                          {p.lines.map((line) => (
                            <p key={line} className="mt-0.5">
                              {line}
                            </p>
                          ))}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </section>
            )}
          </div>
        )}

        <Link href="/marketplace" className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-sm font-subhead text-sm text-charcoal-soft hover:text-brand-black ${focusRing}`}>
          <ArrowLeft className="size-4" aria-hidden="true" />
          {COPY.back}
        </Link>
      </div>
    </div>
  )
}
