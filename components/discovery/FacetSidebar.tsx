'use client'

import { Briefcase, Clock, Handshake, Tag } from 'lucide-react'

import { cn } from '@/lib/utils'
import { PRICE_RANGES, type FacetGroupData, type FacetCounts } from '@/lib/listings/facets'
import { useFacetParams } from '@/components/discovery/useFacetParams'
import { TRUST_TIERS } from '@/components/discovery/facetConstants'
import { HOW_YOU_GET_IT, HOW_YOU_GET_IT_TITLE } from '@/lib/constants/listing'
import { isHowYouGetItOn, toggleHowYouGetIt } from '@/lib/listings/howYouGetIt'
import type { DiscoverTab } from '@/lib/listings/kind'
import { NearYouFilter } from '@/components/discovery/NearYouFilter'
import { FilterSection } from '@/components/discovery/FilterSection'
import { CategoryTree } from '@/components/discovery/CategoryTree'
import type { TreeCategory } from '@/lib/categories/tree'
import { LEVEL_META, roleFilterRows } from '@/lib/listings/levels'
import { WhereToBuyFilter } from '@/components/discovery/WhereToBuyFilter'
import { attrsForCategory, discoverGroups, leadCuisineGroup } from '@/lib/listings/attributeScope'
import { BAR_COLLECTION_TYPE, tabGroups, treeCategories } from '@/lib/listings/quickBar'

function optionClass(isActive: boolean): string {
  return cn(
    'min-h-11 text-left px-3 py-1.5 rounded-lg text-sm font-subhead transition-colors',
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
        'ml-auto text-sm tabular-nums',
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
  /**
   * The Discover tab (ticket 322). Off Businesses, the sections that only
   * describe a business (Level, How You Get It, Where to Buy, Open Now) hide,
   * unless one is already set and needs clearing.
   */
  tab: DiscoverTab
  className?: string
  /**
   * Discover refresh (ticket 434): How You Get It as checkboxes like the rows
   * below it, 44px rows and headings, 12px counts.
   */
  refresh?: boolean
}

export function FacetSidebar({
  cities = [],
  categories = [],
  groups,
  counts,
  hideCityFilter = false,
  showDeals = false,
  showOrderWhereSold = false,
  tab,
  className,
  refresh = false,
}: FacetSidebarProps) {
  const { searchParams, setParam, setParams, getCsv, toggleCsv } = useFacetParams()

  // The counts did not come back. Every count reads 0, and 0 is what this panel
  // uses to grey a control out, so without this the whole sidebar would render
  // dead and tell the visitor that nothing in the directory matches anything.
  // Counts are an affordance; being able to filter at all is the feature. So
  // the badges go away and the controls stay live.
  const countsOff = counts.countsUnavailable === true
  // The collection a home door set ("Professionals"). Not a control here since
  // ticket 323 (the Type section is gone); it still scopes Cuisine below and
  // shows as a chip on the page.
  const activeType = searchParams.get('type') ?? ''
  const businessSections = tab === 'businesses'
  const tabCategories = treeCategories(categories, tab)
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
  // And a group scoped to one kind (the creator groups) shows on its own tab
  // only (lib/listings/quickBar.ts tabGroups).
  const shownGroups = tabGroups(
    discoverGroups(groups, {
      categorySlug: activeCategory || null,
      type: activeType || null,
      categories,
      selectedAttrSlugs: selectedAttrs,
    }),
    tab,
    selectedAttrs
  )
  // Under Food & Dining, Cuisine leads: open, right after Category (ticket 460).
  const cuisine = businessSections
    ? leadCuisineGroup(shownGroups, { categorySlug: activeCategory || null, type: activeType || null, categories })
    : null
  // Multi-select as of 2026-09-04: Products & Services is four location types at
  // once, so this reads like price/attrs rather than the single-value facets.
  const selectedLocationTypes = getCsv('location_type')
  const selectedLevels = getCsv('level')
  // Undefined when the database predates the level migration. The section then
  // stays hidden rather than offering a filter the search cannot answer.
  const levelCounts = counts.level
  const showLevels = countsOff || levelCounts !== undefined || selectedLevels.length > 0

  // One attribute group as a section of checkboxes. Cuisine renders through it
  // too, just higher up, so the two never drift.
  const attributeSection = (group: FacetGroupData, defaultOpen = false) => (
    <FilterSection
      key={group.id}
      refresh={refresh}
      title={group.name}
      defaultOpen={defaultOpen}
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
                'flex',
                refresh ? 'min-h-11' : 'min-h-9',
                'items-center gap-2 text-sm font-subhead select-none',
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
  )

  return (
    // The body of All Filters (ticket 323). The sheet around it holds the
    // title, Clear All and "Show N Results"; every section here is flat, with
    // no More Filters fold, since the sheet is the fold now. Near You, Open
    // Now and How You Get It are on the Quick Bar too: All Filters is all of
    // them in one place.
    <div aria-label="Discovery filters" role="group" className={cn('flex flex-col gap-3', className)}>
      {/* Near You — geolocation, with a city picker behind every failure path */}
      <NearYouFilter cities={cities} showCityFallback={!hideCityFilter} />

      {tabCategories.length > 0 && (
        <FilterSection refresh={refresh} title="Category" active={!!activeCategory}>
          <CategoryTree
            categories={tabCategories}
            counts={countsOff ? undefined : counts.category}
            activeSlug={activeCategory}
            onSelect={(slug) =>
              setParams({
                category: slug,
                attrs: attrsForCategory(selectedAttrs, slug, { groups, categories }).join(','),
              })
            }
            refresh={refresh}
          />
        </FilterSection>
      )}

      {cuisine && attributeSection(cuisine, true)}

      {/* How You Get It (ticket 322): four shopper words over the six stored
          location_type values (lib/constants/listing.ts HOW_YOU_GET_IT). The
          URL keeps the stored values, so old links still work. No per-option
          counts, matching Trust Level. Shown when set even off Businesses, so
          an old link's filter can still be cleared. */}
      {(businessSections || selectedLocationTypes.length > 0) && (
        <FilterSection refresh={refresh} title={HOW_YOU_GET_IT_TITLE} defaultOpen active={selectedLocationTypes.length > 0}>
          <div className="flex flex-col gap-1" role="group" aria-label="Filter by how you get it">
            {HOW_YOU_GET_IT.map(({ id, label }) => {
              const isActive = isHowYouGetItOn(selectedLocationTypes, id)
              const toggle = () =>
                setParam('location_type', toggleHowYouGetIt(selectedLocationTypes, id).join(','))
              if (refresh) {
                return (
                  <label key={id} className="flex min-h-11 items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={isActive}
                      onChange={toggle}
                      className="rounded border-charcoal/30 text-brand-black focus:ring-brand-black/20"
                    />
                    <span className="text-sm font-subhead text-brand-black">{label}</span>
                  </label>
                )
              }
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={toggle}
                  className={optionClass(isActive)}
                >
                  {label}
                </button>
              )
            })}
          </div>
        </FilterSection>
      )}

      {/* The Quick Bar's Professionals, which phones no longer show (ticket 437). */}
      {refresh && businessSections && (
        <label className="flex min-h-11 items-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={activeType === BAR_COLLECTION_TYPE}
            onChange={() =>
              setParam('type', activeType === BAR_COLLECTION_TYPE ? '' : BAR_COLLECTION_TYPE)
            }
            className="rounded border-charcoal/30 text-brand-black focus:ring-brand-black/20"
          />
          <Briefcase className="size-4 text-charcoal" aria-hidden="true" />
          <span className="text-sm font-subhead text-brand-black">Professionals</span>
        </label>
      )}

      {/* Open Now means hours, which only a business keeps. Shown when set
          on another tab, so an old link's filter can still be cleared. */}
      {(businessSections || openNow) && (
        <label className="flex min-h-11 items-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={openNow}
            onChange={() => setParam('open_now', openNow ? '' : '1')}
            className="rounded border-charcoal/30 text-brand-black focus:ring-brand-black/20"
          />
          <Clock className="size-4 text-charcoal" aria-hidden="true" />
          <span className="text-sm font-subhead text-brand-black">Open Now</span>
          {!countsOff && <CountTag n={counts.openNow} />}
        </label>
      )}

      {/* Open to partnerships (ticket 134). No count: facet_counts has no
          partnerships row, and a missing badge is honest where a 0 would not be. */}
      {tab !== 'events' || partners ? (
        <label className="flex min-h-11 items-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={partners}
            onChange={() => setParam('partners', partners ? '' : '1')}
            className="rounded border-charcoal/30 text-brand-black focus:ring-brand-black/20"
          />
          <Handshake className="size-4 text-charcoal" aria-hidden="true" />
          <span className="text-sm font-subhead text-brand-black">Open to Partnerships</span>
        </label>
      ) : null}

      {/* Has deals (part G). No count, the same as partnerships. Shown when
          picked even with the flag off, so it can be cleared. */}
      {(showDeals || deals) && (
        <label className="flex min-h-11 items-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={deals}
            onChange={() => setParam('deals', deals ? '' : '1')}
            className="rounded border-charcoal/30 text-brand-black focus:ring-brand-black/20"
          />
          <Tag className="size-4 text-charcoal" aria-hidden="true" />
          <span className="text-sm font-subhead text-brand-black">Has Deals</span>
        </label>
      )}

      <FilterSection refresh={refresh} title="Price" defaultOpen active={selectedPrices.length > 0}>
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
                  'flex-1 h-11 rounded-lg border text-sm font-subhead font-semibold transition-colors',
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

      {/* Role: where a business sits in the supply chain, the levels The
          Collective maps. Multi-select, matching a main level or an extra.
          Shoppers pick Growers & Raw Goods, Makers or Suppliers only: Shop or
          Service is the default and goes unsaid (ticket 327, founder
          2026-12-06), so its row shows only to take off an old ?level=local.
          Every role stays visible and clickable at 0: an empty role is a gap
          worth showing ("No suppliers listed yet"), not a dead control.
          Spec: docs/blacqlist/product/business-levels-2026-10.md. Moved off the
          page into All Filters by ticket 323 (the Type section above it is gone). */}
      {(businessSections || selectedLevels.length > 0) && showLevels && (
        <FilterSection refresh={refresh} title="Role" active={selectedLevels.length > 0}>
          <div className="flex flex-col gap-1" role="group" aria-label="Filter by role">
            {roleFilterRows(selectedLevels).map((level) => {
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

      {!hideCityFilter && (
        <FilterSection refresh={refresh} title="City" active={!!activeCity}>
          <select
            value={activeCity}
            onChange={(e) => setParam('city', e.target.value)}
            aria-label="Filter by city"
            className="w-full h-11 rounded-lg border border-charcoal/30 bg-white font-subhead text-sm text-brand-black px-3 focus:outline-none focus:ring-2 focus:ring-brand-black/20 focus:border-brand-black"
          >
            <option value="">All Cities</option>
            {cities.map(({ slug, name }) => (
              <option key={slug} value={slug}>
                {name}
              </option>
            ))}
          </select>
        </FilterSection>
      )}

      {/* Attribute groups (Identity & Ownership, Amenities, Cuisine, Niche, …) */}
      {shownGroups.filter((group) => group !== cuisine).map((group) => attributeSection(group))}

      {/* Delivery apps and "sold near" zip (part D). Shown when set even with
          the flag off, so the filter can be cleared. */}
      {(businessSections || whereToBuyActive) && (showOrderWhereSold || whereToBuyActive) && (
        <FilterSection refresh={refresh} title="Where to Buy" active={whereToBuyActive}>
          <WhereToBuyFilter refresh={refresh} />
        </FilterSection>
      )}

      <FilterSection refresh={refresh} title="Trust Level" active={!!activeTrust}>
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
    </div>
  )
}
