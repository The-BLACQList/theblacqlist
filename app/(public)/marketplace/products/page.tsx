import type { Metadata } from 'next'
import { Package } from 'lucide-react'
import Link from 'next/link'

import { createServiceClient } from '@/lib/supabase/server'
import {
  isShopSelling,
  PURCHASABLE_PRODUCTS_VIEW,
  type PurchasableNonNull,
} from '@/lib/marketplace/purchasable'
import { ProductCard } from '@/components/marketplace/ProductCard'
import { MyStoresPrompt } from '@/components/marketplace/myStores/MyStoresPrompt'
import { isFeatureEnabled } from '@/lib/env'

export const metadata: Metadata = {
  title: 'Products | Shop',
  description: 'Browse products from Black-owned businesses. Shop local, ship nationwide.',
}

export const revalidate = 3600

export default async function MarketplaceProductsPage() {
  const serviceClient = createServiceClient()

  // Ticket 221: only products that can be bought now, and none until the cart
  // is on (lib/marketplace/purchasable.ts). The view also keeps the page on
  // Growth or Premium (ticket 105).
  const { data: rows } = isShopSelling()
    ? await serviceClient
        .from(PURCHASABLE_PRODUCTS_VIEW)
        .select(
          'id, name, global_slug, description, min_price_cents, compare_at_price_cents, price_display_text, cover_image_url, shipping_options, listing_id, listings!inner(name, slug)'
        )
        .order('created_at', { ascending: false })
        .limit(48)
        .overrideTypes<PurchasableNonNull[]>()
    : { data: null }

  type ListingRef = { name: string; slug: string } | null

  const products = (rows ?? []).map((p) => {
    const listing = p.listings as ListingRef
    return {
      ...p,
      price_cents: p.min_price_cents,
      vendor_name: listing?.name ?? undefined,
      vendor_slug: listing?.slug ?? undefined,
    }
  })

  return (
    <div className="min-h-screen bg-cream">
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
              <li className="text-charcoal" aria-current="page">
                Products
              </li>
            </ol>
          </nav>
          <h1 className="font-headline text-3xl text-brand-black">Products</h1>
          <p className="font-body text-sm text-charcoal-soft mt-1">
            {products.length > 0
              ? `${products.length} product${products.length === 1 ? '' : 's'} from Black-owned businesses`
              : 'Products from Black-owned businesses'}
          </p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 md:px-6 lg:px-8 py-8">
        {/* Ticket 214: ask for the shopper's stores before the first results. */}
        {isFeatureEnabled('marketplaceOpen') && <MyStoresPrompt />}
        {products.length === 0 ? (
          <div className="rounded-xl border border-charcoal/10 bg-white py-20 text-center">
            <Package className="size-12 text-charcoal/20 mx-auto mb-4" aria-hidden="true" />
            <p className="font-headline text-lg text-brand-black">No products yet</p>
            <p className="font-body text-sm text-charcoal-soft mt-2 max-w-xs mx-auto">
              Vendors are building their storefronts. Check back soon, or list your own business.
            </p>
            <Link
              href="/for-business#start"
              className="inline-flex items-center h-10 px-5 mt-5 rounded-full bg-amber-gold text-brand-black font-subhead font-bold text-sm hover:bg-light-gold transition-colors"
            >
              List Your Business
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
            {products.map((p) => (
              <ProductCard key={p.id} product={p} showVendor />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
