'use client'

import { SlidersHorizontal, Clock, Handshake, Tag } from 'lucide-react'

import { cn } from '@/lib/utils'
import { PRICE_RANGES, type FacetGroupData, type FacetCounts } from '@/lib/listings/facets'
import {
  useFacetParams,
  FACET_KEYS,
  LOCATION_KEYS,
  clearEntries,
} from '@/components/discovery/useFacetParams'
import { COLLECTION_TYPES, TRUST_TIERS } from '@/components/discovery/facetConstants'
import { HOW_YOU_GET_IT, HOW_YOU_GET_IT_TITLE } from '@/lib/constants/listing'
import {
  howYouGetItChips,
  isHowYouGetItOn,
  toggleHowYouGetIt,
} from '@/lib/listings/howYouGetIt'
import type { DiscoverTab } from '@/lib/listings/kind'
import { NearYouFilter } from '@/components/discovery/NearYouFilter'
import { FilterSection } from '@/components/discovery/FilterSection'
import { CategoryTree } from '@/components/discovery/CategoryTree'
import type { TreeCategory } from '@/lib/categories/tree'
import { MoreFilters } from '@/components/discovery/MoreFilters'
import { countMoreFilters } from '@/components/discovery/moreFiltersCount'
import { BUSINESS_LEVELS, LEVEL_META } from '@/lib/listings/levels'
import { WhereToBuyFilter } from '@/components/discovery/WhereToBuyFilter'
import { discoverGroups } from '@/lib/listings/attributeScope'

function optionClass(isActive: boolean): string {
  return cn(
    'text-left px-3 py-1.5 rounded-lg text-sm font-subhead transition-colors',
    isActive
      ? 'bg-brand-black text-white font-semibold'
      : 'text-charcoal hover:bg-pale-lavender hover:text-brand-black'
  )
}

// `active` is for a count on the black selected pill, where charcoal is unreadable.
function CountTag({ n, active = false }: { n: number; active?: boolean }) {
  return (
    <span
      className={cn(
        'ml-auto text-[11px] tabular-nums',
        active ? 'text-white/80' : 'text-charcoal-soft'
      )}
      aria-hidden="true"
    >
      {n}
    </span>
  )
}

export interface FacetSidebarProps {
  cities?: { name: string; slug: string }[]
  /**
   * Every active category, parents and subcategories. The tree nests them; the
   * chips need the subcategories too, or a picked child shows as its raw slug.
   */
  categories?: TreeCategory[]
  groups: FacetGroupData[]
  counts: FacetCounts
  hideCityFilter?: boolean
  /** Shows the "Has deals" filter (part G): the coupons flag, read on the server. */
  showDeals?: boolean
  /** Shows "Where to buy" (part D): the orderWhereSold flag, read on the server. */
  showOrderWhereSold?: boolean
  /** Shows the Jobs type (ticket 291): the jobsOpen flag, read on the server. */
  showJobs?: boolean
  /**
   * The Discover tab (ticket 322). Off Businesses, the sections that only
   * describe a business (Type, Level, How You Get It, Where to Buy) hide.
   * Undefined on /search, which has no tabs and keeps every section.
   */
  tab?: DiscoverTab
  className?: string
}

export function FacetSidebar({
  cities = [],
  categories = [],
  groups,
  counts,
  hideCityFilter = false,
  showDeals = false,
  showOrderWhereSold = false,
  showJobs = false,
  tab,
  className,
}: FacetSidebarProps) {
  const { searchParams, setParam, setParams, getCsv, toggleCsv } = useFacetParams()

  // The counts did not come back. Every count reads 0, and 0 is what this panel
  // uses to grey a control out, so without this the whole sidebar would render
  // dead and tell the visitor that nothing in the directory matches anything.
  // Counts are an affordance; being able to filter at all is the feature. So
  // the badges go away and the controls stay live.
  const countsOff = counts.countsUnavailable === true
  // Undefined until the RPC returns per-type counts: no badges, nothing disabled.
  const typeCounts = countsOff ? undefined : counts.type

  const activeType = searchParams.get('type') ?? ''
  // Business sections show on the Businesses tab and on /search (no tab).
  const businessSections = !tab || tab === 'businesses'
  // Since 322 Type lists collections only: Creators and Events are tabs, and
  // "Businesses" is the tab itself. Jobs closed (founder 2026-11-27, "take jobs
  // off altogether"): no Jobs type unless the flag is on.
  const typeOptions = showJobs
    ? COLLECTION_TYPES
    : COLLECTION_TYPES.filter(({ value }) => value !== 'job')
  const activeCategory = searchParams.get('category') ?? ''
  const activeCity = searchParams.get('city') ?? ''
  const activeTrust = searchParams.get('trust_tier') ?? ''
  const openNow = searchParams.get('open_now') === '1'
  const partners = searchParams.get('partners') === '1'
  const deals = searchParams.get('deals') === '1'
  const whereToBuyActive = getCsv('order_on').length > 0 || !!searchParams.get('sold_near')
  const selectedPrices = getCsv('price')
  const selectedAttrs = getCsv('attrs')
  // Cuisine shows under Food & Dining or Restaurants only (ticket 316,
  // lib/listings/attributeScope.ts). The chips still get every group.
  const shownGroups = discoverGroups(groups, {
    categorySlug: activeCategory || null,
    type: activeType || null,
    categories,
    selectedAttrSlugs: selectedAttrs,
  })
  // Multi-select as of 2026-09-04: Products & Services is four location types at
  // once, so this reads like price/attrs rather than the single-value facets.
  const selectedLocationTypes = getCsv('location_type')
  const selectedLevels = getCsv('level')
  // Undefined when the database predates the level migration. The section then
  // stays hidden rather than offering a filter the search cannot answer.
  const levelCounts = counts.level
  const showLevels = countsOff || levelCounts !== undefined || selectedLevels.length > 0

  const clearableKeys = [
    ...(hideCityFilter ? FACET_KEYS.filter((k) => k !== 'city') : FACET_KEYS),
    ...LOCATION_KEYS,
  ]
  const hasActiveFilters = clearableKeys.some((k) => !!searchParams.get(k))

  const moreCount = countMoreFilters({
    category: activeCategory,
    prices: selectedPrices,
    // One per How You Get It chip, so "Visit Them" reads as 1, not 2 values.
    locationTypes: howYouGetItChips(selectedLocationTypes).map((c) => c.label),
    attrs: selectedAttrs,
    trustTier: activeTrust,
  })

  function clearAll() {
    setParams(clearEntries(clearableKeys, searchParams.get('sort')))
  }

  return (
    <aside aria-label="Discovery filters" className={cn('flex flex-col gap-3', className)}>
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 font-subhead text-sm font-semibold text-brand-black">
          <SlidersHorizontal className="size-4" aria-hidden="true" />
          Filters
        </span>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={clearAll}
            className="text-xs font-subhead text-charcoal underline underline-offset-2 hover:text-brand-black"
          >
            Clear All
          </button>
        )}
      </div>

      {/* Near You — geolocation, with a city picker behind every failure path */}
      <NearYouFilter cities={cities} showCityFallback={!hideCityFilter} />

      {/* Open now */}
      <label className="flex items-center gap-2 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={openNow}
          onChange={() => setParam('open_now', openNow ? '' : '1')}
          className="rounded border-charcoal/30 text-brand-black focus:ring-brand-black/20"
        />
        <Clock className="size-4 text-charcoal" aria-hidden="true" />
        <span className="text-sm font-subhead text-brand-black">Open now</span>
        {!countsOff && <CountTag n={counts.openNow} />}
      </label>

      {/* Open to partnerships (ticket 134). No count: facet_counts has no
          partnerships row, and a missing badge is honest where a 0 would not be. */}
      <label className="flex items-center gap-2 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={partners}
          onChange={() => setParam('partners', partners ? '' : '1')}
          className="rounded border-charcoal/30 text-brand-black focus:ring-brand-black/20"
        />
        <Handshake className="size-4 text-charcoal" aria-hidden="true" />
        <span className="text-sm font-subhead text-brand-black">Open to partnerships</span>
      </label>

      {/* Has deals (part G). No count, the same as partnerships. Shown when
          picked even with the flag off, so it can be cleared. */}
      {(showDeals || deals) && (
        <label className="flex items-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={deals}
            onChange={() => setParam('deals', deals ? '' : '1')}
            className="rounded border-charcoal/30 text-brand-black focus:ring-brand-black/20"
          />
          <Tag className="size-4 text-charcoal" aria-hidden="true" />
          <span className="text-sm font-subhead text-brand-black">Has deals</span>
        </label>
      )}

      {/* Type opens by default: it is what most visitors reach for first.
          Level stays open too, being four buttons the Collective maps.
          Everything else sits under More filters, and each
          section there starts closed unless it holds an active filter. Category is closed on
          purpose: open, the tree is two Tab stops per parent, and a keyboard
          user would cross all of them to get from the search box to the
          results (e2e/keyboard-a11y.spec.ts J7). */}
      {businessSections && (
      <FilterSection title="Type" defaultOpen active={!!activeType}>
        <div className="flex flex-col gap-1" role="group" aria-label="Filter by type">
          {typeOptions.map(({ value, label }) => {
            const isActive = activeType === value
            const n = typeCounts ? (typeCounts[value] ?? 0) : null
            const disabled = !countsOff && !isActive && n === 0
            return (
              <button
                key={value}
                type="button"
                aria-pressed={isActive}
                disabled={disabled}
                onClick={() => setParam('type', isActive ? '' : value)}
                className={cn(
                  'flex items-center text-left px-3 py-1.5 rounded-lg text-sm font-subhead transition-colors',
                  isActive
                    ? 'bg-brand-black text-white font-semibold'
                    : disabled
                      ? 'text-charcoal-faint cursor-not-allowed'
                      : 'text-charcoal hover:bg-pale-lavender hover:text-brand-black'
                )}
              >
                {label}
                {!countsOff && n !== null && <CountTag n={n} active={isActive} />}
              </button>
            )
          })}
        </div>
      </FilterSection>
      )}

      {/* Where a business sits in the supply chain, the same four levels The
          Collective maps. Multi-select, matching a main level or an extra.
          Every level stays visible and clickable at 0: an empty level is a gap
          worth showing ("No suppliers listed yet"), not a dead control.
          Spec: docs/blacqlist/product/business-levels-2026-10.md. */}
      {businessSections && showLevels && (
        <FilterSection title="Level" defaultOpen active={selectedLevels.length > 0}>
          <div className="flex flex-col gap-1" role="group" aria-label="Filter by level">
            {BUSINESS_LEVELS.map((level) => {
              const isActive = selectedLevels.includes(level)
              const n = levelCounts ? (levelCounts[level] ?? 0) : null
              return (
                <button
                  key={level}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => toggleCsv('level', level)}
                  className={cn('flex items-center', optionClass(isActive))}
                >
                  {LEVEL_META[level].plural}
                  {!countsOff && n !== null && <CountTag n={n} active={isActive} />}
                </button>
              )
            })}
          </div>
        </FilterSection>
      )}

      {/* Delivery apps and "sold near" zip (part D). Shown when set even with
          the flag off, so the filter can be cleared. */}
      {businessSections && (showOrderWhereSold || whereToBuyActive) && (
        <FilterSection title="Where to Buy" active={whereToBuyActive}>
          <WhereToBuyFilter />
        </FilterSection>
      )}

      {!hideCityFilter && (
        <FilterSection title="City" active={!!activeCity}>
          <select
            value={activeCity}
            onChange={(e) => setParam('city', e.target.value)}
            aria-label="Filter by city"
            className="w-full h-10 rounded-lg border border-charcoal/30 bg-white font-subhead text-sm text-brand-black px-3 focus:outline-none focus:ring-2 focus:ring-brand-black/20 focus:border-brand-black"
          >
            <option value="">All cities</option>
            {cities.map(({ slug, name }) => (
              <option key={slug} value={slug}>
                {name}
              </option>
            ))}
          </select>
        </FilterSection>
      )}

      {/* [Decision — founder, 2026-10-15: fewer choices up front. Type, Ownership
          and City stay visible; the rest sits behind one disclosure.] */}
      <MoreFilters count={moreCount}>
      {categories.length > 0 && (
        <FilterSection title="Category" active={!!activeCategory}>
          <CategoryTree
            categories={categories}
            counts={countsOff ? undefined : counts.category}
            activeSlug={activeCategory}
            onSelect={(slug) => setParam('category', slug)}
          />
        </FilterSection>
      )}

      <FilterSection title="Price" active={selectedPrices.length > 0}>
        <div className="flex gap-1.5" role="group" aria-label="Filter by price range">
          {PRICE_RANGES.map((p) => {
            const isActive = selectedPrices.includes(p)
            const n = counts.price[p] ?? 0
            const disabled = !countsOff && !isActive && n === 0
            return (
              <button
                key={p}
                type="button"
                aria-pressed={isActive}
                disabled={disabled}
                onClick={() => toggleCsv('price', p)}
                className={cn(
                  'flex-1 h-9 rounded-lg border text-sm font-subhead font-semibold transition-colors',
                  isActive
                    ? 'bg-brand-black text-white border-brand-black'
                    : disabled
                      ? 'border-charcoal/15 text-charcoal-faint cursor-not-allowed'
                      : 'border-charcoal/30 text-charcoal hover:border-brand-black hover:text-brand-black'
                )}
              >
                {p}
              </button>
            )
          })}
        </div>
      </FilterSection>

      {/* How You Get It (ticket 322): four shopper words over the six stored
          location_type values (lib/constants/listing.ts HOW_YOU_GET_IT). The
          URL keeps the stored values, so old links still work. No per-option
          counts, matching Trust Level. Shown when set even off Businesses, so
          an old link's filter can still be cleared. */}
      {(businessSections || selectedLocationTypes.length > 0) && (
      <FilterSection title={HOW_YOU_GET_IT_TITLE} active={selectedLocationTypes.length > 0}>
        <div className="flex flex-col gap-1" role="group" aria-label="Filter by how you get it">
          {HOW_YOU_GET_IT.map(({ id, label }) => {
            const isActive = isHowYouGetItOn(selectedLocationTypes, id)
            return (
              <button
                key={id}
                type="button"
                aria-pressed={isActive}
                onClick={() =>
                  setParam('location_type', toggleHowYouGetIt(selectedLocationTypes, id).join(','))
                }
                className={optionClass(isActive)}
              >
                {label}
              </button>
            )
          })}
        </div>
      </FilterSection>
      )}

      {/* Attribute groups (Identity & Ownership, Amenities, …) */}
      {shownGroups.map((group) => (
        <FilterSection
          key={group.id}
          title={group.name}
          active={group.values.some((v) => selectedAttrs.includes(v.slug))}
        >
          <div className="flex flex-col gap-1" role="group" aria-label={group.name}>
            {group.values.map((value) => {
              const isActive = selectedAttrs.includes(value.slug)
              const n = counts.attribute[value.id] ?? 0
              const disabled = !countsOff && !isActive && n === 0
              return (
                <label
                  key={value.id}
                  className={cn(
                    'flex items-center gap-2 text-sm font-subhead select-none',
                    disabled
                      ? 'text-charcoal-faint cursor-not-allowed'
                      : 'text-charcoal cursor-pointer hover:text-brand-black'
                  )}
                >
                  <input
                    type="checkbox"
                    checked={isActive}
                    disabled={disabled}
                    onChange={() => toggleCsv('attrs', value.slug)}
                    className="rounded border-charcoal/30 text-brand-black focus:ring-brand-black/20"
                  />
                  {value.name}
                  {!countsOff && <CountTag n={n} />}
                </label>
              )
            })}
          </div>
        </FilterSection>
      ))}

      <FilterSection title="Trust Level" active={!!activeTrust}>
        <div className="flex flex-col gap-1" role="group" aria-label="Filter by trust level">
          {TRUST_TIERS.map(({ value, label }) => {
            const isActive = activeTrust === value
            return (
              <button
                key={value}
                type="button"
                aria-pressed={isActive}
                onClick={() => setParam('trust_tier', isActive ? '' : value)}
                className={optionClass(isActive)}
              >
                {label}
              </button>
            )
          })}
        </div>
      </FilterSection>
      </MoreFilters>
    </aside>
  )
}
