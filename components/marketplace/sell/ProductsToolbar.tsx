'use client'

// Shop round 2, 2b: search and sort above the products list. Both live in the
// URL, so a link to a tab, a search or a sort opens the same view.

import { useState } from 'react'
import { useRouter } from 'next/navigation'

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
  const search = (text: string) => {
    setQ(text)
    router.push(listHref(params, { q: text, page: 1 }))
  }

  // Ticket 430: both fields named on screen, the hint under the name instead
  // of inside the field (rule 25), and 48px fields.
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
}
