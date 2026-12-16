// Track 3: product search on /search. Above the business results, up to five
// Shop items whose names match, with a link to the full results in the Shop.
// It reads in its own Suspense boundary, so businesses never wait on it, and
// a failed read leaves the row out rather than breaking the search.

import Link from 'next/link'
import { ArrowRight } from 'lucide-react'

import { ShopItemCard } from '@/components/marketplace/home/ShopItemCard'
import { loadShopProducts } from '@/lib/marketplace/productSearch'
import { shopSearchHref } from '@/lib/marketplace/productSearchWords'
import type { ShopItem } from '@/lib/marketplace/shopItem'

export const PRODUCT_MATCHES = 5

export async function ProductMatches({ q }: { q: string }) {
  let items: ShopItem[]
  try {
    items = await loadShopProducts({ q, limit: PRODUCT_MATCHES })
  } catch {
    return null
  }
  if (items.length === 0) return null
  return (
    <section aria-labelledby="search-products-heading" data-testid="search-products" className="mb-10">
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <h2 id="search-products-heading" className="font-headline text-xl font-semibold text-brand-black">
          Products in the Shop
        </h2>
        <Link
          href={shopSearchHref(q)}
          className="inline-flex items-center gap-1 whitespace-nowrap font-subhead text-sm font-bold text-amber underline-offset-4 hover:underline"
        >
          See More in the Shop
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-5 [&>*:nth-child(n+5)]:hidden sm:[&>*:nth-child(n+4)]:hidden lg:[&>*:nth-child(n+4)]:flex">
        {items.map((item) => (
          <ShopItemCard key={`${item.kind}:${item.id}`} item={item} />
        ))}
      </div>
    </section>
  )
}
