'use client'

// Ticket 216: a department page below its heading (S6 A, founder 2026-11-08).
// The count line and Sort, the sidebar (1024px and up) or the Filters sheet,
// the chips, and the grid of 215 cards.
//
// The server reads the department once and parses the URL; this component
// filters, counts and sorts that list (lib/marketplace/departmentFilters.ts)
// and writes each change back to the URL with history.replaceState, so a
// reload or a shared link shows the same page without another server trip.
//
// Two filters need the browser: In Your Stores reads the shopper's picks
// (useMyStores, 214), and Near You asks for the shopper's location when it's
// ticked. The rounded point goes in the URL, as on Discover.

import Link from 'next/link'
import { X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { ShopItemCard } from '@/components/marketplace/home/ShopItemCard'
import { roundCoord } from '@/lib/listings/location-params'
import {
  activeCount,
  applyFilters,
  clearFilters,
  countLine,
  deptQuery,
  filterChips,
  optionCounts,
  resultsLine,
  SORT_OPTIONS,
  sortItems,
  toggleFilter,
  type DeptFilters,
  type DeptItem,
  type FilterGroup,
  type SortKey,
} from '@/lib/marketplace/departmentFilters'
import type { ProductDepartment } from '@/lib/marketplace/departments'
import { openMyStoresSheet, useMyStores } from '@/lib/marketplace/myStores/client'

import { EMPTY_DEPARTMENT, FILTER_COPY, NO_RESULTS, NO_STORES } from './copy'
import { FilterGroups, type NearState } from './FilterGroups'
import { FilterSheet } from './FilterSheet'
import { GRID_CLASS, SkeletonCards } from './GridSkeleton'
import { SuggestBrandButton } from './SuggestBrandForm'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber'
const FILTER_KEYS = ['get', 'type', 'price', 'sort', 'lat', 'lng'] as const

/** Writes the filters to the address bar, keeping any other params. */
function writeUrl(f: DeptFilters): void {
  const url = new URL(window.location.href)
  for (const key of FILTER_KEYS) url.searchParams.delete(key)
  for (const [key, value] of new URLSearchParams(deptQuery(f))) url.searchParams.set(key, value)
  const next = `${url.pathname}${url.search}${url.hash}`
  if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
    window.history.replaceState(window.history.state, '', next)
  }
}

export interface DepartmentBrowserProps {
  department: ProductDepartment
  departmentLabel: string
  items: DeptItem[]
  initialFilters: DeptFilters
}

export function DepartmentBrowser({ department, departmentLabel, items, initialFilters }: DepartmentBrowserProps) {
  const [filters, setFilters] = useState(initialFilters)
  const [near, setNear] = useState<NearState>('idle')
  const myStores = useMyStores()

  useEffect(() => writeUrl(filters), [filters])

  const ctx = useMemo(() => ({ myStoreIds: new Set(myStores.stores.map((s) => s.id)) }), [myStores.stores])
  const counts = useMemo(() => optionCounts(items, filters, ctx), [items, filters, ctx])
  const shown = useMemo(() => sortItems(applyFilters(items, filters, ctx), filters.sort), [items, filters, ctx])

  const storesOn = filters.get.includes('stores')
  const storesReady = myStores.status === 'ready'
  const storesKnown = storesReady && myStores.stores.length > 0
  // Until the picks load, In Your Stores can't be counted: grey cards, not a
  // wrong "No products" flash.
  const waitingOnStores = storesOn && !storesReady
  const chips = filterChips(filters, department)
  const active = activeCount(filters)

  const locateThenAdd = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setNear('unsupported')
      return
    }
    setNear('locating')
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setNear('idle')
        const point = { lat: roundCoord(pos.coords.latitude), lng: roundCoord(pos.coords.longitude) }
        setFilters((f) => (f.get.includes('near') ? f : toggleFilter(f, 'get', 'near', point)))
      },
      (err) => setNear(err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable'),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 }
    )
  }

  const onToggle = (group: FilterGroup, value: string) => {
    if (group === 'get' && value === 'near' && !filters.get.includes('near')) {
      if (near !== 'locating') locateThenAdd()
      return
    }
    if (group === 'get' && value === 'near') setNear('idle')
    setFilters((f) => toggleFilter(f, group, value))
  }

  const clear = () => {
    setNear('idle')
    setFilters((f) => clearFilters(f))
  }

  if (items.length === 0) {
    return (
      <section
        data-testid="department-empty"
        aria-labelledby="department-empty-heading"
        className="mt-8 flex max-w-xl flex-col items-start gap-3 rounded-2xl bg-white p-6 ring-1 ring-charcoal/10 md:p-8"
      >
        <h2 id="department-empty-heading" className="font-headline text-2xl text-brand-black">
          {EMPTY_DEPARTMENT.title(departmentLabel)}
        </h2>
        <p className="font-body text-base text-charcoal">{EMPTY_DEPARTMENT.body}</p>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <SuggestBrandButton department={department} departmentLabel={departmentLabel} />
          <Link
            href="/marketplace"
            className={`inline-flex min-h-[44px] items-center rounded-md px-2 font-subhead text-sm font-semibold text-amber hover:text-brand-black ${focusRing}`}
          >
            {EMPTY_DEPARTMENT.browse}
          </Link>
        </div>
      </section>
    )
  }

  const groupProps = { department, filters, counts, storesKnown, near, onToggle }

  return (
    <div data-testid="department-browser">
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <p className="font-body text-sm text-charcoal-soft" data-testid="department-count-line">
          {countLine(items)}
        </p>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <FilterSheet {...groupProps} active={active} results={shown.length} />
          <label htmlFor="department-sort" className="font-subhead text-sm font-semibold text-brand-black">
            {FILTER_COPY.sortLabel}
          </label>
          <select
            id="department-sort"
            value={filters.sort}
            onChange={(e) => setFilters((f) => ({ ...f, sort: e.target.value as SortKey }))}
            className={`h-11 min-w-0 flex-1 rounded-full border border-charcoal/20 bg-white pl-3 pr-8 font-body text-sm text-brand-black sm:flex-none ${focusRing}`}
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-6 lg:grid lg:grid-cols-[232px_minmax(0,1fr)] lg:gap-8">
        <aside aria-label={FILTER_COPY.heading} className="hidden lg:sticky lg:top-24 lg:block lg:max-h-[calc(100vh-7rem)] lg:self-start lg:overflow-y-auto" data-testid="department-sidebar">
          <FilterGroups idPrefix="side" {...groupProps} />
        </aside>

        <div className="min-w-0">
          {chips.length > 0 && (
            <div
              role="group"
              aria-label={FILTER_COPY.chipsLabel}
              data-testid="department-chips"
              className="-mx-4 mb-4 flex items-center gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:-mx-6 md:px-6 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0 [&::-webkit-scrollbar]:hidden"
            >
              {chips.map((c) => (
                <button
                  key={`${c.group}:${c.value}`}
                  type="button"
                  onClick={() => onToggle(c.group, c.value)}
                  aria-label={`${FILTER_COPY.removeChip} ${c.label}`}
                  className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-brand-black px-3.5 font-body text-[13px] font-medium text-white hover:bg-charcoal ${focusRing}`}
                >
                  {c.label}
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              ))}
              <button
                type="button"
                onClick={clear}
                className={`inline-flex min-h-[44px] shrink-0 items-center whitespace-nowrap rounded-md px-2 font-subhead text-sm font-semibold text-amber hover:text-brand-black ${focusRing}`}
              >
                {FILTER_COPY.clear}
              </button>
            </div>
          )}

          <p className="sr-only" role="status" aria-live="polite">
            {waitingOnStores ? '' : resultsLine(shown.length)}
          </p>

          {storesOn && storesReady && myStores.stores.length === 0 && (
            <div
              data-testid="department-no-stores"
              className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 ring-1 ring-charcoal/10"
            >
              <p className="font-body text-sm text-charcoal">{NO_STORES.body}</p>
              <button
                type="button"
                onClick={(e) => openMyStoresSheet(e.currentTarget)}
                className={`inline-flex min-h-[44px] items-center rounded-full bg-brand-black px-5 font-subhead text-sm font-bold text-white hover:bg-charcoal ${focusRing}`}
              >
                {NO_STORES.action}
              </button>
            </div>
          )}

          {waitingOnStores ? (
            <div aria-busy="true" data-testid="department-stores-loading">
              <SkeletonCards />
            </div>
          ) : shown.length === 0 ? (
            <section
              data-testid="department-no-results"
              aria-labelledby="department-no-results-heading"
              className="flex flex-col items-start gap-2 rounded-2xl bg-white p-6 ring-1 ring-charcoal/10"
            >
              <h2 id="department-no-results-heading" className="font-headline text-xl text-brand-black">
                {NO_RESULTS.title}
              </h2>
              <p className="font-body text-sm text-charcoal-soft">{NO_RESULTS.body}</p>
              <button
                type="button"
                onClick={clear}
                className={`mt-2 inline-flex min-h-[44px] items-center rounded-full bg-brand-black px-5 font-subhead text-sm font-bold text-white hover:bg-charcoal ${focusRing}`}
              >
                {FILTER_COPY.clear}
              </button>
            </section>
          ) : (
            <div className={GRID_CLASS} data-testid="department-grid" data-count={shown.length}>
              {shown.map((d) => (
                <ShopItemCard key={`${d.item.kind}:${d.item.id}`} item={d.item} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
