'use client'

import { X } from 'lucide-react'

import type { FacetGroupData } from '@/lib/listings/facets'
import {
  useFacetParams,
  FACET_KEYS,
  LOCATION_KEYS,
  clearEntries,
} from '@/components/discovery/useFacetParams'
import {
  ENTITY_TYPE_LABEL,
  TRUST_TIER_LABEL,
  OWNERSHIP_LABEL_MAP,
} from '@/components/discovery/facetConstants'
import { howYouGetItChips, removeHowYouGetItChip } from '@/lib/listings/howYouGetIt'
import { parseLocationFromQuery } from '@/lib/listings/location-params'
import { isBusinessLevel, LEVEL_META } from '@/lib/listings/levels'
import { isOrderPlatform, ORDER_PLATFORMS } from '@/lib/listings/whereSold'
import { cn } from '@/lib/utils'

interface ActiveFilterChipsProps {
  groups: FacetGroupData[]
  categories?: { name: string; slug: string }[]
  cities?: { name: string; slug: string }[]
  hideCityFilter?: boolean
  /**
   * Keys a Quick Bar already shows as pressed buttons or rows (ticket 323,
   * lib/listings/quickBar.ts barShown): no chip for those. 'location' is the
   * Near Me triple. Clear All still clears them.
   */
  hideKeys?: readonly string[]
  /** Attribute values a Quick Bar menu already shows (Creators: Niche, Platform). */
  hideAttrs?: readonly string[]
  className?: string
  /** Discover refresh (ticket 434): 44px chips. */
  refresh?: boolean
}

interface Chip {
  label: string
  onRemove: () => void
}

export function ActiveFilterChips({
  groups,
  categories = [],
  cities = [],
  hideCityFilter = false,
  hideKeys = [],
  hideAttrs = [],
  className,
  refresh = false,
}: ActiveFilterChipsProps) {
  const { searchParams, setParam, setParams, getCsv, removeCsv } = useFacetParams()

  const clearableKeys = [
    ...(hideCityFilter ? FACET_KEYS.filter((k) => k !== 'city') : FACET_KEYS),
    ...LOCATION_KEYS,
  ]

  // slug → display name for attribute values and taxonomies
  const attrLabel: Record<string, string> = {}
  for (const g of groups) for (const v of g.values) attrLabel[v.slug] = v.name
  const catLabel: Record<string, string> = Object.fromEntries(categories.map((c) => [c.slug, c.name]))
  const cityLabel: Record<string, string> = Object.fromEntries(cities.map((c) => [c.slug, c.name]))

  const chips: Chip[] = []
  const shows = (key: string) => !hideKeys.includes(key)

  const type = searchParams.get('type')
  // Professionals is a button on the Businesses bar (ticket 343), so it gets no chip there.
  if (type && shows('type'))
    chips.push({ label: ENTITY_TYPE_LABEL[type] ?? type, onRemove: () => setParam('type', '') })

  const category = searchParams.get('category')
  if (category && shows('category'))
    chips.push({ label: catLabel[category] ?? category, onRemove: () => setParam('category', '') })

  const city = searchParams.get('city')
  if (city && !hideCityFilter)
    chips.push({ label: cityLabel[city] ?? city, onRemove: () => setParam('city', '') })

  const trust = searchParams.get('trust_tier')
  if (trust) chips.push({ label: TRUST_TIER_LABEL[trust] ?? trust, onRemove: () => setParam('trust_tier', '') })

  const ownership = searchParams.get('ownership')
  if (ownership)
    chips.push({
      label: OWNERSHIP_LABEL_MAP[ownership] ?? ownership,
      onRemove: () => setParam('ownership', ''),
    })

  // How You Get It (ticket 322). Distinct from the Near You filter below, which
  // is about where the SEARCHER is: this one has no coordinates in it.
  //
  // One chip per shopper word, not one per stored value and not one for the
  // whole key. The Products & Services door arrives as two words at once, and
  // each can go on its own. A value from an old link that fills no whole word
  // still gets a chip, so it can be seen and removed.
  const locationTypes = getCsv('location_type')
  for (const chip of shows('location_type') ? howYouGetItChips(locationTypes) : [])
    chips.push({
      label: chip.label,
      onRemove: () =>
        setParam('location_type', removeHowYouGetItChip(locationTypes, chip).join(',')),
    })

  // One chip per level, so "Makers" can go while "Suppliers" stays.
  for (const value of getCsv('level'))
    chips.push({
      label: isBusinessLevel(value) ? LEVEL_META[value].plural : value,
      onRemove: () => removeCsv('level', value),
    })

  // One chip for the whole location filter, not three. Removing it takes the
  // distance sort with it, since that sort cannot be honored without coordinates.
  // Parsed, not merely present: a chip reading "Within 10 miles" over results the
  // server never filtered is the one thing this feature must never do.
  const location = parseLocationFromQuery((key) => searchParams.get(key))
  if (location && shows('location'))
    chips.push({
      label: `Within ${location.radius} ${location.radius === 1 ? 'Mile' : 'Miles'}`,
      onRemove: () => setParams(clearEntries(LOCATION_KEYS, searchParams.get('sort'))),
    })

  if (searchParams.get('open_now') === '1' && shows('open_now'))
    chips.push({ label: 'Open Now', onRemove: () => setParam('open_now', '') })

  if (searchParams.get('partners') === '1' && shows('partners'))
    chips.push({ label: 'Open to Partnerships', onRemove: () => setParam('partners', '') })

  if (searchParams.get('deals') === '1')
    chips.push({ label: 'Has Deals', onRemove: () => setParam('deals', '') })

  // One chip per delivery app, like levels (part D).
  for (const value of getCsv('order_on'))
    chips.push({
      label: isOrderPlatform(value) ? `Order on ${ORDER_PLATFORMS[value].label}` : value,
      onRemove: () => removeCsv('order_on', value),
    })

  const soldNear = searchParams.get('sold_near')
  if (soldNear)
    chips.push({ label: `Sold Near ${soldNear}`, onRemove: () => setParam('sold_near', '') })

  for (const p of getCsv('price')) chips.push({ label: p, onRemove: () => removeCsv('price', p) })

  for (const slug of getCsv('attrs').filter((a) => !hideAttrs.includes(a)))
    chips.push({ label: attrLabel[slug] ?? slug, onRemove: () => removeCsv('attrs', slug) })

  if (chips.length === 0) return null

  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)} aria-label="Active filters">
      {chips.map((chip, i) => (
        <button
          key={`${chip.label}-${i}`}
          type="button"
          onClick={chip.onRemove}
          className={cn('inline-flex', refresh ? 'min-h-11' : 'min-h-9', 'items-center gap-1.5 rounded-full border border-charcoal/20 bg-pale-lavender px-3 text-sm font-subhead font-semibold text-brand-black hover:bg-pale-lavender/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber')}
        >
          {chip.label}
          <X className="size-3.5" aria-hidden="true" />
          <span className="sr-only">Remove filter</span>
        </button>
      ))}
      {/* Under a Quick Bar one chip is enough: Clear All also lets go of the
          bar's own picks (every key, the bar's too). */}
      {(chips.length > 1 || hideKeys.length > 0) && (
        <button
          type="button"
          onClick={() => setParams(clearEntries(clearableKeys, searchParams.get('sort')))}
          className={cn('inline-flex', refresh ? 'min-h-11' : 'min-h-9', 'items-center px-1 text-sm font-subhead font-semibold text-charcoal underline underline-offset-2 hover:text-brand-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber')}
        >
          Clear All
        </button>
      )}
    </div>
  )
}
