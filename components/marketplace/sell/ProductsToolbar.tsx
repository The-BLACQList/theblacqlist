'use client'

// Shop round 2, 2b: search and sort above the products list. Both live in the
// URL, so a link to a tab, a search or a sort opens the same view.

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Search, X } from 'lucide-react'

import { useLookNew } from '@/components/signed-in/LookNew'
import { fieldClass } from '@/components/signed-in/kit/FormSection'
import { BTN_SECONDARY } from '@/components/signed-in/member/look'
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
  const lookNew = useLookNew()
  const search = (text: string) => {
    setQ(text)
    router.push(listHref(params, { q: text, page: 1 }))
  }

  // Ticket 430: both fields named on screen, the hint under the name instead
  // of inside the field (rule 25), and 48px fields.
  if (lookNew)
    return (
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_240px] md:items-end" data-testid="products-toolbar">
        <form
          role="search"
          className="grid gap-1.5"
          onSubmit={(e) => {
            e.preventDefault()
            search(q.trim())
          }}
        >
          <label htmlFor="products-search" className="font-subhead text-base font-semibold text-ink">
            Search Your Products
          </label>
          <p id="products-search-hint" className="font-subhead text-sm text-charcoal">
            By name, type or SKU.
          </p>
          <div className="flex items-center gap-3">
            <input
              id="products-search"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-describedby="products-search-hint"
              className={fieldClass(false)}
              data-testid="products-search"
            />
            <button type="submit" className={`${BTN_SECONDARY} shrink-0`}>
              Search
            </button>
          </div>
        </form>
        <div className="grid gap-1.5">
          <label htmlFor="products-sort" className="font-subhead text-base font-semibold text-ink">
            Sort
          </label>
          <select
            id="products-sort"
            value={params.sort}
            onChange={(e) => router.push(listHref(params, { sort: e.target.value as ProductSort, page: 1 }))}
            className={fieldClass(false)}
            data-testid="products-sort"
          >
            {PRODUCT_SORTS.map((s) => (
              <option key={s} value={s}>
                {PRODUCT_SORT_LABELS[s]}
              </option>
            ))}
          </select>
        </div>
      </div>
    )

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
