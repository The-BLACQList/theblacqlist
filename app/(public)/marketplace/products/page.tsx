import type { Metadata } from 'next'
import { Package, SearchX } from 'lucide-react'
import Link from 'next/link'

import { SHOP_GRID_CLASS, ShopItemCard } from '@/components/marketplace/home/ShopItemCard'
import { MyStoresPrompt } from '@/components/marketplace/myStores/MyStoresPrompt'
import { isFeatureEnabled } from '@/lib/env'
import { cleanCity } from '@/lib/marketplace/makersByCity'
import { loadShopProducts } from '@/lib/marketplace/productSearch'
import { cleanQuery } from '@/lib/marketplace/productSearchWords'

export const metadata: Metadata = {
  title: 'Products | Shop',
  description: 'Browse products from Black-owned businesses. Shop local, ship nationwide.',
}

export const revalidate = 3600

export default async function MarketplaceProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; city?: string | string[] }>
}) {
  const params = await searchParams
  const q = cleanQuery(params.q)
  const city = cleanCity(params.city)
  // Track 3: the Shop bar search lands here, and Makers by City on Shop Home
  // adds ?city=. Ticket 221 rules still hold: only items that can be bought
  // now, and none until the cart is on.
  const items = await loadShopProducts({ q, city })
  const crumb = q ? 'Search' : city ? `Made in ${city}` : 'Products'
  const heading = q ? `Results for “${q}”` : city ? `Made in ${city}` : 'Products'

  return (
    <div className="min-h-screen bg-white">
      <div className="mx-auto max-w-7xl px-4 pb-16 pt-6 md:px-6 lg:px-8">
        <nav aria-label="Breadcrumb" className="mb-3">
          <ol className="flex items-center gap-1.5 font-body text-xs text-charcoal-soft">
            <li>
              <Link href="/marketplace" className="hover:text-brand-black">
                Shop
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li className="text-brand-black" aria-current="page">
              {crumb}
            </li>
          </ol>
        </nav>
        <div className="mb-6 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h1 className="font-headline text-2xl font-semibold text-brand-black md:text-3xl" data-testid="products-heading">
            {heading}
          </h1>
          {items.length > 0 && (
            <p className="font-body text-sm text-charcoal-soft" data-testid="products-count">
              {items.length} {items.length === 1 ? 'Item' : 'Items'}
            </p>
          )}
        </div>

        {/* Ticket 214: ask for the shopper's stores before the first results. */}
        {isFeatureEnabled('marketplaceOpen') && <MyStoresPrompt />}

        {items.length > 0 ? (
          <div className={SHOP_GRID_CLASS} data-testid="products-grid">
            {items.map((item) => (
              <ShopItemCard key={`${item.kind}:${item.id}`} item={item} />
            ))}
          </div>
        ) : q || city ? (
          <div className="rounded-2xl bg-[#f5f5f7] px-6 py-16 text-center" data-testid="products-no-results">
            <SearchX className="mx-auto mb-4 size-10 text-charcoal/30" aria-hidden="true" />
            <h2 className="font-headline text-lg text-brand-black">
              {q ? <>Nothing Matches “{q}” Yet</> : <>Nothing from {city} Yet</>}
            </h2>
            <p className="mx-auto mt-2 max-w-sm font-body text-sm text-charcoal-soft">
              Try a shorter word, or browse a department above.
            </p>
            <Link
              href="/marketplace"
              className="mt-5 inline-flex min-h-[44px] items-center rounded-full bg-brand-black px-5 font-subhead text-sm font-bold text-white hover:bg-charcoal"
            >
              Back to the Shop
            </Link>
          </div>
        ) : (
          <div className="rounded-2xl bg-[#f5f5f7] px-6 py-20 text-center">
            <Package className="mx-auto mb-4 size-12 text-charcoal/20" aria-hidden="true" />
            <h2 className="font-headline text-lg text-brand-black">No Products Yet</h2>
            <p className="mx-auto mt-2 max-w-xs font-body text-sm text-charcoal-soft">
              Vendors are building their storefronts. Check back soon, or list your own business.
            </p>
            <Link
              href="/for-business#start"
              className="mt-5 inline-flex h-10 items-center rounded-full bg-amber-gold px-5 font-subhead text-sm font-bold text-brand-black transition-colors hover:bg-light-gold"
            >
              List Your Business
            </Link>
          </div>
        )}
      </div>
    </div>
  )
}
