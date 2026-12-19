import Link from 'next/link'
import type { Metadata } from 'next'
import { Package, Briefcase, Store, ArrowRight } from 'lucide-react'

import { createServiceClient } from '@/lib/supabase/server'
import { STOREFRONT_TIERS } from '@/lib/marketplace/visibility'
import {
  isShopSelling,
  PURCHASABLE_PRODUCTS_VIEW,
  type PurchasableNonNull,
} from '@/lib/marketplace/purchasable'
import { getPlanAvailability, isTierOpen } from '@/lib/stripe/availability'
import { ProductCard } from '@/components/marketplace/ProductCard'
import { ServiceCard } from '@/components/marketplace/ServiceCard'
import { AT_STORES_ROW, NEW_ROW, SHOPS_ROW } from '@/components/marketplace/home/copy'
import { FoundSideList } from '@/components/marketplace/home/FoundSideList'
import { FoundThisWeek } from '@/components/marketplace/home/FoundThisWeek'
import { KeepShopping } from '@/components/marketplace/home/KeepShopping'
import { MakersByCity } from '@/components/marketplace/home/MakersByCity'
import { FindItNearYou } from '@/components/marketplace/home/FindItNearYou'
import { ShopItemCard } from '@/components/marketplace/home/ShopItemCard'
import { ShopListCard } from '@/components/marketplace/home/ShopListCard'
import { ShopRow } from '@/components/marketplace/home/ShopRow'
import { ShopTileCard } from '@/components/marketplace/home/ShopTileCard'
import { Reveal } from '@/components/motion/Reveal'
import { isFeatureEnabled } from '@/lib/env'
import { DEPARTMENT_LABELS } from '@/lib/marketplace/departments'
import { loadNearYou } from '@/lib/marketplace/nearYou'
import { FEATURED_DEPARTMENT, loadShopHome, SIDE_LIST_SIZE } from '@/lib/marketplace/shopHome'
import { departmentHref } from '@/lib/marketplace/shopItem'
import { LIST_MATCHING_READY } from '@/lib/marketplace/workingList'

export const metadata: Metadata = {
  title: 'Shop',
  description:
    'Shop products and book services from Black-owned businesses. Visit their storefronts and keep the dollar circulating.',
}

export const revalidate = 3600

export default async function MarketplacePage() {
  if (!isFeatureEnabled('marketplaceOpen')) return <LegacyShopPage />
  return <ShopHomePage />
}

/**
 * Ticket 215: the Shop home. Rows are full width, five across; no side tray
 * and no bottom bar on a phone. A read that fails throws to
 * (index)/error.tsx; an empty row isn't drawn. Rows rise in as they scroll
 * into view.
 *
 * Ticket 404 (round 8b "B, Mapped", founder 2026-12-18), top to bottom:
 *   1. Paste Your List., the compact list card.
 *   2. Found This Week, the owner carousel, and a priced side list of three
 *      from the featured department: under the carousel on a phone, beside it
 *      from 1024px (8 + 4 of 12 columns). With fewer than 2 shops the
 *      carousel hides and the side list goes full width.
 *   3. Keep Shopping, signed in only (read in the browser).
 *   4. The featured department, New in the Shop, Shops to Know and At Stores
 *      Near You.
 *   5. Find It Near You (405): products stocked at the shopper's stores, their
 *      store rows and the 406 map, narrowed in the browser.
 *   6. Makers by City, last.
 * The dark band and the department tiles are gone: the departments stay in
 * the header bar. The page's h1 is for screen readers only.
 */
async function ShopHomePage() {
  const [home, nearYou] = await Promise.all([loadShopHome(DEPARTMENT_LABELS[FEATURED_DEPARTMENT]), loadNearYou()])
  // Shop My List needs list matching (218).
  const cueReady = isFeatureEnabled('aiAssistant') && LIST_MATCHING_READY
  const carousel = home.found.length > 0
  const side = home.featured.items.slice(0, SIDE_LIST_SIZE)
  // The side list already shows a short featured department, so its row
  // would only repeat it.
  const featuredRow = side.length === 0 || home.featured.items.length > SIDE_LIST_SIZE

  return (
    <div className="min-h-screen bg-cream">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-4 md:gap-12 md:px-6 md:py-8 lg:px-8">
        <h1 className="sr-only">The BLACQList Shop</h1>
        <ShopListCard cueReady={cueReady} />
        {(carousel || side.length > 0) && (
          <div className="grid gap-4 lg:grid-cols-12 lg:items-start lg:gap-6">
            {carousel && <FoundThisWeek shops={home.found} className={side.length > 0 ? 'lg:col-span-8' : 'lg:col-span-12'} />}
            <FoundSideList
              items={side}
              shipsBy={home.featured.shipsBy}
              moreHref={departmentHref(home.featured.department)}
              wide={!carousel}
              className={carousel ? 'lg:col-span-4' : 'lg:col-span-12'}
            />
          </div>
        )}
        <KeepShopping />
        {featuredRow && (
          <ShopRow
            id="shop-row-featured"
            title={home.featured.title}
            moreHref={departmentHref(home.featured.department)}
            count={home.featured.items.length}
          >
            {home.featured.items.map((item) => (
              <ShopItemCard key={item.id} item={item} />
            ))}
          </ShopRow>
        )}
        {home.newest.length > 0 && (
          <Reveal>
            <ShopRow
              id="shop-row-new"
              title={NEW_ROW.title}
              moreHref="/marketplace/products"
              count={home.newest.length}
            >
              {home.newest.map((item) => (
                <ShopItemCard key={`${item.kind}:${item.id}`} item={item} />
              ))}
            </ShopRow>
          </Reveal>
        )}
        {home.shops.length > 0 && (
          <Reveal>
            <ShopRow
              id="shop-row-shops"
              title={SHOPS_ROW.title}
              moreHref="/vendors"
              moreLabel={SHOPS_ROW.more}
              count={home.shops.length}
              columns="shops"
            >
              {home.shops.map((shop) => (
                <ShopTileCard key={shop.id} shop={shop} />
              ))}
            </ShopRow>
          </Reveal>
        )}
        {home.atStores.length > 0 && (
          <Reveal>
            <ShopRow
              id="shop-row-stores"
              title={AT_STORES_ROW.title}
              note={AT_STORES_ROW.note}
              moreHref="/marketplace/products"
              count={home.atStores.length}
            >
              {home.atStores.map((item) => (
                <ShopItemCard key={item.id} item={item} />
              ))}
            </ShopRow>
          </Reveal>
        )}
        <Reveal>
          <FindItNearYou data={nearYou} />
        </Reveal>
        {home.cities.length > 0 && (
          <Reveal>
            <MakersByCity cities={home.cities} />
          </Reveal>
        )}
      </div>
    </div>
  )
}

/** The Shop page before 215, kept while FEATURE_MARKETPLACE_OPEN is off. */
async function LegacyShopPage() {
  const serviceClient = createServiceClient()

  // Ticket 221: only products that can be bought now, and none until the cart
  // is on (lib/marketplace/purchasable.ts). The view also keeps the page on
  // Growth or Premium (ticket 105).
  const { data: productRows } = isShopSelling()
    ? await serviceClient
        .from(PURCHASABLE_PRODUCTS_VIEW)
        .select(
          'id, name, global_slug, description, min_price_cents, compare_at_price_cents, price_display_text, cover_image_url, shipping_options, listing_id, listings!inner(name, slug)'
        )
        .order('created_at', { ascending: false })
        .limit(8)
        .overrideTypes<PurchasableNonNull[]>()
    : { data: null }

  // Latest active services
  const { data: serviceRows } = await serviceClient
    .from('marketplace_services')
    .select(
      'id, name, global_slug, description, starting_price_cents, price_display_text, duration_text, delivery_mode, booking_url, cover_image_url, listing_id, listings!inner(name, slug)'
    )
    .eq('status', 'active')
    .in('listings.tier', STOREFRONT_TIERS)
    .order('created_at', { ascending: false })
    .limit(8)

  type ListingRef = { name: string; slug: string } | null

  const products = (productRows ?? []).map((p) => {
    const listing = p.listings as ListingRef
    return {
      ...p,
      price_cents: p.min_price_cents,
      vendor_name: listing?.name ?? undefined,
      vendor_slug: listing?.slug ?? undefined,
    }
  })

  const services = (serviceRows ?? []).map((s) => {
    const listing = s.listings as ListingRef
    return {
      ...s,
      vendor_name: listing?.name ?? undefined,
      vendor_slug: listing?.slug ?? undefined,
    }
  })

  const hasProducts = products.length > 0
  const hasServices = services.length > 0

  // Storefronts need Growth. The copy below says selling is open only when the
  // live `plans` table can sell Growth (ticket 143). The page is cached for an
  // hour, so the copy follows the price IDs within that window.
  const growthOpen = isTierOpen(await getPlanAvailability(serviceClient), 'growth')
  const emptyLine = growthOpen
    ? 'Storefronts are just opening.'
    : "Vendor storefronts aren't open yet."

  return (
    <div className="min-h-screen bg-cream">
      {/* Hero */}
      <section className="bg-brand-black py-16 md:py-20">
        <div className="max-w-7xl mx-auto px-4 md:px-6 lg:px-8">
          <p className="font-subhead text-xs font-semibold text-gold uppercase tracking-widest mb-3">
            The BLACQList Shop
          </p>
          <h1 className="font-headline text-4xl md:text-5xl text-white leading-tight max-w-2xl">
            Shop Black. Book Black. <span className="text-gold">Keep the dollar moving.</span>
          </h1>
          <p className="font-body text-base text-white/60 mt-4 max-w-xl">
            Products and services from Black-owned businesses, in one place.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 mt-8">
            <Link
              href="/marketplace/products"
              className="inline-flex items-center gap-2 h-11 px-6 rounded-full bg-amber-gold text-brand-black font-subhead font-bold text-sm hover:bg-light-gold transition-colors min-h-[44px]"
            >
              <Package className="size-4 shrink-0" aria-hidden="true" />
              Browse Products
            </Link>
            <Link
              href="/marketplace/services"
              className="inline-flex items-center gap-2 h-11 px-6 rounded-full border border-white/30 text-white font-subhead font-bold text-sm hover:bg-white/10 transition-colors min-h-[44px]"
            >
              <Briefcase className="size-4 shrink-0" aria-hidden="true" />
              Browse Services
            </Link>
            <Link
              href="/vendors"
              className="inline-flex items-center gap-2 h-11 px-6 rounded-full border border-white/30 text-white font-subhead font-bold text-sm hover:bg-white/10 transition-colors min-h-[44px]"
            >
              <Store className="size-4 shrink-0" aria-hidden="true" />
              Browse Storefronts
            </Link>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 md:px-6 lg:px-8 py-12 space-y-16">
        {/* Products section */}
        <section aria-labelledby="products-heading">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 id="products-heading" className="font-headline text-2xl text-brand-black">
                Featured Products
              </h2>
              <p className="font-body text-sm text-charcoal-soft mt-0.5">
                Shipped nationwide or available for pickup
              </p>
            </div>
            <Link
              href="/marketplace/products"
              className="inline-flex items-center gap-1 font-subhead text-sm font-semibold text-amber hover:text-light-gold transition-colors"
              aria-label="View all products"
            >
              View All <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>

          {hasProducts ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
              {products.map((p) => (
                <ProductCard key={p.id} product={p} showVendor />
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-charcoal/10 bg-white py-16 text-center">
              <Package className="size-10 text-charcoal/20 mx-auto mb-3" aria-hidden="true" />
              <p className="font-subhead text-sm font-semibold text-brand-black">No products yet</p>
              <p className="font-body text-xs text-charcoal-soft mt-1 max-w-xs mx-auto">
                {emptyLine} Products will show up here as businesses add them.
              </p>
              <Link
                href="/for-business#start"
                className="inline-flex items-center gap-1.5 mt-4 font-subhead text-sm font-semibold text-amber hover:text-light-gold"
              >
                List Your Business <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
          )}
        </section>

        {/* Services section */}
        <section aria-labelledby="services-heading">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 id="services-heading" className="font-headline text-2xl text-brand-black">
                Featured Services
              </h2>
              <p className="font-body text-sm text-charcoal-soft mt-0.5">
                Book sessions, request quotes, or hire a professional
              </p>
            </div>
            <Link
              href="/marketplace/services"
              className="inline-flex items-center gap-1 font-subhead text-sm font-semibold text-amber hover:text-light-gold transition-colors"
              aria-label="View all services"
            >
              View All <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>

          {hasServices ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
              {services.map((s) => (
                <ServiceCard key={s.id} service={s} showVendor />
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-charcoal/10 bg-white py-16 text-center">
              <Briefcase className="size-10 text-charcoal/20 mx-auto mb-3" aria-hidden="true" />
              <p className="font-subhead text-sm font-semibold text-brand-black">No services yet</p>
              <p className="font-body text-xs text-charcoal-soft mt-1 max-w-xs mx-auto">
                {emptyLine} Services will show up here as businesses add them.
              </p>
            </div>
          )}
        </section>

        {/* Vendor CTA. Storefronts are Growth+. While Growth cannot be bought
            (decision D-M, 2026-09-01), a "start selling" CTA would route an
            owner to a paywall they cannot pass, so the offer is the free
            listing. Once Growth opens (ticket 143), the CTA says selling comes
            with Growth. /for-vendors follows the same availability. */}
        <section className="rounded-xl bg-pale-lavender px-6 py-10 text-center">
          <h2 className="font-headline text-2xl text-brand-black">
            {growthOpen ? 'Sell here with Growth.' : 'Get listed now. Sell here later.'}
          </h2>
          <p className="font-body text-sm text-charcoal-soft mt-2 max-w-md mx-auto">
            {growthOpen
              ? 'Start with a free listing, then move it to the Growth plan to add up to 25 products and services.'
              : "Vendor storefronts aren't open yet. Adding your business to the directory is free, and it's where every storefront will start."}
          </p>
          <div className="flex flex-col sm:flex-row gap-3 mt-6 justify-center">
            <Link
              href="/for-business#start"
              className="inline-flex items-center gap-2 h-11 px-6 rounded-full bg-brand-black text-white font-subhead font-bold text-sm hover:bg-charcoal transition-colors min-h-[44px]"
            >
              List Your Business
            </Link>
            <Link
              href="/for-vendors"
              className="inline-flex items-center gap-2 h-11 px-6 rounded-full border border-brand-black text-brand-black font-subhead font-bold text-sm hover:bg-brand-black hover:text-white transition-colors min-h-[44px]"
            >
              {growthOpen ? 'How Selling Works' : 'When Selling Opens'}
            </Link>
          </div>
        </section>
      </div>
    </div>
  )
}
