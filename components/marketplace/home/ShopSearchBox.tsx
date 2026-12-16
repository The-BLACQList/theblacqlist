'use client'

// Track 3: the search box in the Shop bar on every Shop page (C base with B's
// search first). A plain GET form, so it works before the page hydrates; it
// lands on /marketplace/products?q=, and shows the words back there.

import { Search } from 'lucide-react'
import { usePathname, useSearchParams } from 'next/navigation'

import { MAX_SEARCH_LENGTH } from '@/lib/marketplace/productSearchWords'
import { cn } from '@/lib/utils'

export const SHOP_SEARCH_PLACEHOLDER = 'Search Products'

export function ShopSearchForm({ value, className }: { value: string; className?: string }) {
  return (
    <form
      role="search"
      action="/marketplace/products"
      method="get"
      data-testid="shop-search"
      className={cn(
        'flex min-w-0 items-center gap-2 rounded-full border border-charcoal/25 bg-white pl-3.5 pr-1 focus-within:border-brand-black focus-within:ring-1 focus-within:ring-brand-black',
        className
      )}
    >
      <label htmlFor="shop-search-q" className="sr-only">
        Search the Shop
      </label>
      <Search className="size-4 shrink-0 text-charcoal-soft" aria-hidden="true" />
      <input
        key={value}
        id="shop-search-q"
        name="q"
        type="search"
        defaultValue={value}
        maxLength={MAX_SEARCH_LENGTH}
        enterKeyHint="search"
        autoComplete="off"
        placeholder={SHOP_SEARCH_PLACEHOLDER}
        className="h-10 min-w-0 flex-1 bg-transparent font-body text-sm text-brand-black placeholder:text-charcoal-soft focus:outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      <button
        type="submit"
        className="inline-flex h-8 shrink-0 items-center rounded-full bg-brand-black px-3.5 font-subhead text-xs font-bold text-white hover:bg-charcoal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
      >
        Search
      </button>
    </form>
  )
}

/** The form with the current search filled in on the results page. */
export function ShopSearchBox({ className }: { className?: string }) {
  const pathname = usePathname()
  const params = useSearchParams()
  const value = pathname === '/marketplace/products' ? (params.get('q') ?? '') : ''
  return <ShopSearchForm value={value} className={className} />
}
