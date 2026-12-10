'use client'

import { ChevronDown, LoaderCircle, MapPin } from 'lucide-react'
import { TRUST_TIERS } from '@/components/discovery/facetConstants'
import { RADIUS_OPTIONS } from '@/lib/listings/location-params'
import { NO_FILTERS, activeFilterCount } from '@/lib/map/filterListings'
import type { MapFilterProps } from '@/lib/map/types'
import { cn } from '@/lib/utils'

export function chipClass(active: boolean): string {
  return cn(
    'inline-flex min-h-11 shrink-0 items-center rounded-full border px-4 text-[14px] font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber',
    active
      ? 'border-ink bg-ink text-white'
      : 'border-hairline bg-white text-ink hover:border-ink/40'
  )
}

type ChipProps = Pick<MapFilterProps, 'filters' | 'onFilters' | 'entityTypes'>
type NearChipProps = ChipProps & Pick<MapFilterProps, 'onNearMe' | 'onRadius' | 'locating'>

/**
 * Quick filters: apply on tap, no submit. Active chips are filled and pressed.
 * Near me comes first; once it is on, the radius chips sit right beside it.
 */
export function FilterChips({ filters, onFilters, entityTypes, onNearMe, onRadius, locating }: NearChipProps) {
  const near = filters.near
  return (
    <>
      {/* Cue's answer narrowed the map to its businesses (ticket 335). */}
      {filters.cueIds && (
        <button
          type="button"
          aria-label="Show All, Cue’s picks are showing"
          onClick={() => onFilters({ cueIds: null })}
          className={chipClass(true)}
        >
          Show All
        </button>
      )}
      <button
        type="button"
        aria-pressed={near !== null}
        aria-busy={locating}
        disabled={locating}
        onClick={() => (near ? onFilters({ near: null }) : onNearMe())}
        className={cn(chipClass(near !== null), 'gap-1.5 disabled:cursor-wait')}
      >
        {locating ? (
          <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        ) : (
          <MapPin className="size-4" aria-hidden="true" />
        )}
        {locating ? 'Finding you…' : 'Near Me'}
      </button>
      {near && (
        <div role="group" aria-label="Distance" className="flex shrink-0 gap-2">
          {RADIUS_OPTIONS.map((miles) => (
            <button
              key={miles}
              type="button"
              aria-pressed={near.radiusMiles === miles}
              onClick={() => onRadius(miles)}
              className={chipClass(near.radiusMiles === miles)}
            >
              {miles} mi
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        aria-pressed={filters.openNow}
        onClick={() => onFilters({ openNow: !filters.openNow })}
        className={chipClass(filters.openNow)}
      >
        Open Now
      </button>
      {/* Discover's three tabs (ticket 347): one is always on, Businesses first. */}
      {entityTypes.length > 1 &&
        entityTypes.map((t) => (
          <button
            key={t.value}
            type="button"
            aria-pressed={filters.entityType === t.value}
            onClick={() => onFilters({ entityType: t.value })}
            className={chipClass(filters.entityType === t.value)}
          >
            {t.label}
          </button>
        ))}
    </>
  )
}

/**
 * The slower filters: category and trust level, plus a way back to everything.
 * Trust Level is Discover's (one level each), so both views count the same.
 */
export function FilterExtras({ filters, onFilters, categories }: Omit<ChipProps, 'entityTypes'> & Pick<MapFilterProps, 'categories'>) {
  const count = activeFilterCount(filters)
  return (
    <div className="flex flex-wrap items-center gap-3">
      <label htmlFor="map-category-filter" className="sr-only">
        Filter by category
      </label>
      <div className="relative min-w-[200px] flex-1">
        <select
          id="map-category-filter"
          value={filters.categorySlug}
          onChange={(e) => onFilters({ categorySlug: e.target.value })}
          className="min-h-11 w-full appearance-none rounded-xl border border-hairline bg-white pl-4 pr-10 text-[14px] text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-charcoal"
          aria-hidden="true"
        />
      </div>
      <label htmlFor="map-trust-filter" className="sr-only">
        Filter by trust level
      </label>
      <div className="relative min-w-[160px] flex-1">
        <select
          id="map-trust-filter"
          value={filters.trustTier}
          onChange={(e) => onFilters({ trustTier: e.target.value })}
          className="min-h-11 w-full appearance-none rounded-xl border border-hairline bg-white pl-4 pr-10 text-[14px] text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
        >
          <option value="">Any Trust Level</option>
          {TRUST_TIERS.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-charcoal"
          aria-hidden="true"
        />
      </div>
      {(count > 0 || filters.query) && (
        <button
          type="button"
          onClick={() => onFilters(NO_FILTERS)}
          className="min-h-11 rounded-xl px-2 text-[14px] font-semibold text-amber underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
        >
          Clear All
        </button>
      )}
    </div>
  )
}
