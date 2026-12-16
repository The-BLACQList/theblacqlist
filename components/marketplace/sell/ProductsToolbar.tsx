'use client'

// Shop round 2, 2b: search and sort above the products list. Both live in the
// URL, so a link to a tab, a search or a sort opens the same view.

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Search, X } from 'lucide-react'

import {
  PRODUCT_SORTS,
  PRODUCT_SORT_LABELS,
  listHref,
  type ListParams,
  type ProductSort,
} from '@/lib/marketplace/productsList'

export function ProductsToolbar({ params }: { params: ListParams }) {
  const router = useRouter()
  const [q, setQ] = useState(params.q)

  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="products-toolbar">
      <form
        role="search"
        className="flex w-full min-w-0 items-center gap-2 rounded-full border border-charcoal/15 bg-white px-4 sm:w-auto sm:flex-1"
        onSubmit={(e) => {
          e.preventDefault()
          router.push(listHref(params, { q: q.trim(), page: 1 }))
        }}
      >
        <Search className="size-4 shrink-0 text-charcoal-soft" aria-hidden="true" />
        <label htmlFor="products-search" className="sr-only">
          Search Your Products
        </label>
        <input
          id="products-search"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search by name, type or SKU"
          className="h-11 min-w-0 flex-1 bg-transparent font-body text-sm text-brand-black outline-none"
          data-testid="products-search"
        />
        {params.q && (
          <button
            type="button"
            aria-label="Clear Search"
            onClick={() => {
              setQ('')
              router.push(listHref(params, { q: '', page: 1 }))
            }}
            className="flex size-8 items-center justify-center rounded-full text-charcoal-soft hover:bg-charcoal/5"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
      </form>
      <label className="flex items-center gap-2 font-subhead text-xs font-semibold text-charcoal">
        <span className="hidden sm:inline">Sort</span>
        <select
          value={params.sort}
          onChange={(e) => router.push(listHref(params, { sort: e.target.value as ProductSort, page: 1 }))}
          className="h-11 rounded-full border border-charcoal/15 bg-white px-4 font-body text-sm text-brand-black"
          aria-label="Sort Products"
          data-testid="products-sort"
        >
          {PRODUCT_SORTS.map((s) => (
            <option key={s} value={s}>
              {PRODUCT_SORT_LABELS[s]}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}
