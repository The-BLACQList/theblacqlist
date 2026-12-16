import { cache } from 'react'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { Package, Briefcase, MapPin, ArrowLeft, Palmtree } from 'lucide-react'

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

interface Props {
  params: Promise<{ slug: string }>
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

  const [{ data: productRows }, { data: serviceRows }, { data: shop }] = await Promise.all([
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
          .limit(24)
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
      .select('shop_about, vacation_mode, vacation_note')
      .eq('listing_id', listing.id)
      .maybeSingle(),
  ])

  const products = (productRows ?? []).map((p) => ({ ...p, price_cents: p.min_price_cents }))
  const services = serviceRows ?? []

  // Away shops keep their storefront: shoppers who follow a link read the note.
  const away = sells && shop?.vacation_mode ? vacationNote(shop.vacation_note) : null
  const about = sells ? shop?.shop_about?.trim() || null : null

  if (listing.entity_type !== 'vendor' && products.length === 0 && services.length === 0 && !away) {
    return null
  }

  return { listing, products, services, away, about }
})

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

export default async function VendorStorefrontPage({ params }: Props) {
  const { slug } = await params
  const storefront = await getStorefront(slug)

  if (!storefront) notFound()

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

  // Track 3: the one Shop card, with this shop's name and city.
  const products = storefront.products.map((p) => sellerItem(p, { name: listing.name, city: city?.name ?? null }))

  const services = storefront.services.map((s) => ({
    ...s,
    vendor_name: undefined,
    vendor_slug: undefined,
  }))

  const hasProducts = products.length > 0
  const hasServices = services.length > 0

  return (
    <div className="min-h-screen bg-cream">
      {banner && (
        <div className="relative h-36 w-full overflow-hidden bg-charcoal/10 sm:h-48 md:h-60" data-testid="storefront-banner">
          <Image
            src={banner.src}
            alt=""
            fill
            priority
            sizes="100vw"
            className="object-cover"
            unoptimized={banner.unoptimized}
          />
        </div>
      )}

      {/* Header */}
      <div className="bg-white border-b border-charcoal/10 py-8">
        <div className="max-w-7xl mx-auto px-4 md:px-6 lg:px-8">
          <nav aria-label="Breadcrumb" className="mb-3">
            <ol className="flex items-center gap-1.5 font-body text-xs text-charcoal-faint">
              <li>
                <Link href="/marketplace" className="hover:text-charcoal">
                  Shop
                </Link>
              </li>
              <li aria-hidden="true">/</li>
              <li className="text-charcoal truncate max-w-[200px]" aria-current="page">
                {listing.name}
              </li>
            </ol>
          </nav>

          <div className="flex items-center gap-4">
            {logo && (
              <Image
                src={logo.src}
                alt={logo.alt}
                width={64}
                height={64}
                unoptimized={logo.unoptimized}
                className="size-16 shrink-0 rounded-xl border border-charcoal/10 bg-white object-contain"
                data-testid="storefront-logo"
              />
            )}
            <h1 className="font-headline text-3xl text-brand-black">{listing.name}</h1>
          </div>

          <div className="flex flex-wrap items-center gap-3 mt-1.5">
            {category && (
              <span className="font-subhead text-xs text-charcoal-soft">{category.name}</span>
            )}
            {city && (
              <span className="flex items-center gap-1 font-body text-xs text-charcoal-soft">
                <MapPin className="size-3 shrink-0" aria-hidden="true" />
                {city.name}, {city.state_abbr}
              </span>
            )}
            {listing.trust_tier === 'verified' && (
              <span className="px-2 py-0.5 rounded-full bg-green-100 font-subhead text-xs font-semibold text-green-700">
                Verified
              </span>
            )}
          </div>

          {listing.tagline && (
            <p className="font-body text-sm text-charcoal-soft mt-2 max-w-2xl leading-relaxed">
              {listing.tagline}
            </p>
          )}
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 md:px-6 lg:px-8 py-10 space-y-14">
        {away && (
          <div
            className="flex items-start gap-3 rounded-xl border border-amber-gold/60 bg-amber-50 p-5"
            role="status"
            data-testid="storefront-away"
          >
            <Palmtree className="mt-0.5 size-5 shrink-0 text-amber" aria-hidden="true" />
            <div>
              <p className="font-subhead text-sm font-bold text-brand-black">This Shop Is Away Right Now</p>
              <p className="mt-0.5 font-body text-sm text-charcoal">{away}</p>
            </div>
          </div>
        )}

        {about && (
          <section aria-labelledby="vendor-about-heading" className="max-w-3xl" data-testid="storefront-about">
            <h2 id="vendor-about-heading" className="font-headline text-xl text-brand-black">
              About This Shop
            </h2>
            <p className="mt-2 whitespace-pre-line font-body text-sm leading-relaxed text-charcoal">{about}</p>
          </section>
        )}

        {/* Products */}
        {hasProducts || hasServices ? (
          <>
            {hasProducts && (
              <section aria-labelledby="vendor-products-heading">
                <div className="flex items-center gap-2 mb-5">
                  <Package className="size-5 text-charcoal-faint" aria-hidden="true" />
                  <h2
                    id="vendor-products-heading"
                    className="font-headline text-xl text-brand-black"
                  >
                    Products
                  </h2>
                  <span className="ml-1 font-body text-xs text-charcoal-faint">
                    ({products.length})
                  </span>
                </div>
                <div className={SHOP_GRID_CLASS} data-testid="storefront-products">
                  {products.map((item) => (
                    <ShopItemCard key={item.id} item={item} />
                  ))}
                </div>
              </section>
            )}

            {hasServices && (
              <section aria-labelledby="vendor-services-heading">
                <div className="flex items-center gap-2 mb-5">
                  <Briefcase className="size-5 text-charcoal-faint" aria-hidden="true" />
                  <h2
                    id="vendor-services-heading"
                    className="font-headline text-xl text-brand-black"
                  >
                    Services
                  </h2>
                  <span className="ml-1 font-body text-xs text-charcoal-faint">
                    ({services.length})
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
                  {services.map((s) => (
                    <ServiceCard key={s.id} service={s} showVendor={false} />
                  ))}
                </div>
              </section>
            )}
          </>
        ) : away ? null : (
          <div className="rounded-xl border border-charcoal/10 bg-white py-20 text-center">
            <Package className="size-12 text-charcoal/20 mx-auto mb-4" aria-hidden="true" />
            <p className="font-headline text-lg text-brand-black">No marketplace listings yet</p>
            <p className="font-body text-sm text-charcoal-soft mt-2 max-w-xs mx-auto">
              {listing.name} hasn&apos;t added any products or services to the marketplace yet.
              Check back soon.
            </p>
          </div>
        )}

        <Link
          href="/marketplace"
          className="inline-flex items-center gap-1.5 font-subhead text-xs text-charcoal-faint hover:text-charcoal"
        >
          <ArrowLeft className="size-3" aria-hidden="true" />
          Back to Shop
        </Link>
      </div>
    </div>
  )
}
