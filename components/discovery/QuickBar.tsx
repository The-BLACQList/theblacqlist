'use client'

import {
  Briefcase,
  Clock,
  Handshake,
  Heart,
  LoaderCircle,
  MapPin,
  ShoppingBag,
  Wifi,
  X,
} from 'lucide-react'

import { cn } from '@/lib/utils'
import { useFacetParams, LOCATION_KEYS, clearEntries } from '@/components/discovery/useFacetParams'
import { isLocateFailure, useLocate } from '@/components/discovery/useLocate'
import { AllFiltersSheet } from '@/components/discovery/AllFiltersSheet'
import { MenuOption, QuickMenu, quickPillClass } from '@/components/discovery/QuickMenu'
import { useDiscoverTune } from '@/components/discovery/tune/tuneContext'
import type { FacetSidebarProps } from '@/components/discovery/FacetSidebar'
import { HOW_YOU_GET_IT, HOW_YOU_GET_IT_TITLE } from '@/lib/constants/listing'
import {
  activeHowYouGetIt,
  isHowYouGetItOn,
  isProductsServicesOn,
  toggleHowYouGetIt,
  toggleProductsServices,
} from '@/lib/listings/howYouGetIt'
import { parseLocationFromQuery } from '@/lib/listings/location-params'
import { BAR_COLLECTION_TYPE, CREATOR_MENU_GROUPS, categoryRows } from '@/lib/listings/quickBar'
import { attrsForCategory, leadCuisineGroup } from '@/lib/listings/attributeScope'
import type { DiscoverTab } from '@/lib/listings/kind'

/** Near Me failing in the bar. Short, and true on a city page too (the city picker lives in All Filters). */
const BAR_FAILURE_COPY = {
  denied: 'Location is off for this site. You can turn it on in your browser settings.',
  unavailable: 'We could not get your location just now. Try Near Me again in a moment.',
  unsupported: 'This browser cannot share a location.',
} as const

/** A row that scrolls sideways and runs to the screen edge on phones. No scrollbar drawn. */
const swipeRow =
  '-mx-4 flex items-center gap-2 overflow-x-auto px-4 py-0.5 md:-mx-6 md:px-6 lg:-mx-8 lg:px-8 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'

interface QuickBarProps extends FacetSidebarProps {
  /** Results for the current URL, for "Show N Results" in All Filters. */
  total: number
  /**
   * The map (ticket 348, founder 2026-12-10): the category rows show from
   * `lg` up only, where the map has its panel; below that it is the phone
   * layout and keeps its map. Categories stay in All Filters.
   */
  categoriesFrom?: 'lg'
}

/**
 * The Quick Bar (ticket 323, founder pick "A · Quick Bar").
 *
 * One row of the filters people reach for most, different per tab, with All
 * Filters pinned at its left; then a sideways row of categories:
 *
 * - **Businesses:** Professionals · Products & Services · Near Me · Open Now ·
 *   How You Get It ▾, and the category groups. A group opens its
 *   subcategories in a second row. Professionals narrows the group row to its
 *   own groups. Under Food & Dining the second row starts with Cuisine ▾
 *   (ticket 460); picked cuisines keep their chips, since phones can hide this
 *   bar. The two first buttons are the home page doors of the same
 *   names (ticket 343, founder 2026-12-09): Professionals is the
 *   `?type=professional` collection, Products & Services is They Come to You +
 *   Online & Shipped, so How You Get It ▾ shows "2" while it is on.
 * - **Creators:** Near Me · Niche ▾ · Platform ▾ · Open to Partnerships, and
 *   the crafts (Photography & Videography, Graphic Design, Musicians &
 *   Singers, Podcasters…). Near Me shows here since ticket 326: a
 *   photographer or a dancer is someone you hire nearby.
 * - **Events:** Near Me · Online.
 *
 * Everything here applies on tap and is a pressed button, so none of it gets
 * a chip under the bar (lib/listings/quickBar.ts barShown).
 */
export function QuickBar({ tab, total, categoriesFrom, ...filters }: QuickBarProps) {
  const { searchParams, setParam, setParams, getCsv, toggleCsv } = useFacetParams()
  const { state, locate, reset } = useLocate()

  const location = parseLocationFromQuery((key) => searchParams.get(key))
  const openNow = searchParams.get('open_now') === '1'
  const partners = searchParams.get('partners') === '1'
  const professionals = searchParams.get('type') === BAR_COLLECTION_TYPE
  const locationTypes = getCsv('location_type')
  const productsServices = isProductsServicesOn(locationTypes)
  const attrs = getCsv('attrs')
  const countsOff = filters.counts.countsUnavailable === true

  const activeSlug = searchParams.get('category')
  const { row, activeGroup, subs } = categoryRows(filters.categories ?? [], {
    tab,
    activeSlug,
    type: searchParams.get('type'),
    counts: countsOff ? undefined : filters.counts.category,
  })

  // A member's interests lead the Businesses groups (ticket 444). Null everywhere else.
  const tune = useDiscoverTune()
  const mine = (tab === 'businesses' && tune?.settled) || []
  const chips = mine.length > 0 ? [...row.filter((c) => mine.includes(c.slug)), ...row.filter((c) => !mine.includes(c.slug))] : row

  function nearMe() {
    if (location) {
      reset()
      setParams(clearEntries(LOCATION_KEYS, searchParams.get('sort')))
    } else locate()
  }

  const nearMeButton = (
    <button
      type="button"
      aria-pressed={location !== null}
      aria-busy={state === 'locating'}
      disabled={state === 'locating'}
      onClick={nearMe}
      className={cn(quickPillClass(location !== null), 'disabled:cursor-wait')}
    >
      {state === 'locating' ? (
        <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
      ) : (
        <MapPin className="size-4" aria-hidden="true" />
      )}
      {location ? `Near Me · ${location.radius} mi` : 'Near Me'}
    </button>
  )

  const creatorMenus = (Object.keys(CREATOR_MENU_GROUPS) as (keyof typeof CREATOR_MENU_GROUPS)[])
    .map((key) => ({ key, group: filters.groups.find((g) => g.slug === CREATOR_MENU_GROUPS[key]) }))
    .filter((m): m is { key: keyof typeof CREATOR_MENU_GROUPS; group: NonNullable<typeof m.group> } => !!m.group)

  // Cuisine starts the kinds row under Food & Dining (ticket 460). A cuisine
  // with nothing in it is left out unless it is picked, as in categoryRows.
  const cuisine =
    tab === 'businesses'
      ? leadCuisineGroup(filters.groups, {
          categorySlug: activeSlug,
          type: searchParams.get('type'),
          categories: filters.categories ?? [],
        })
      : null
  const cuisines = (cuisine?.values ?? []).filter(
    (v) => countsOff || attrs.includes(v.slug) || (filters.counts.attribute[v.id] ?? 0) > 0
  )

  function setCategory(slug: string) {
    setParams({
      category: slug,
      attrs: attrsForCategory(attrs, slug, {
        groups: filters.groups,
        categories: filters.categories ?? [],
      }).join(','),
    })
  }

  function pickCategory(slug: string) {
    setCategory(activeSlug === slug ? '' : slug)
  }

  return (
    <div className="flex flex-col gap-1.5 pt-1.5 pb-2 md:gap-2 md:pt-2 md:pb-3">
      <div role="group" aria-label="Quick filters" className={swipeRow}>
        {/* Pinned: stays at the left edge while the row scrolls under it. */}
        {/* With the refresh it is the Filters button in the top row (ticket 437). */}
        {!filters.refresh && (
        <div className="sticky left-0 z-10 -my-0.5 shrink-0 bg-white py-0.5 pr-1 before:absolute before:inset-y-0 before:right-full before:w-4 before:bg-white md:before:w-6 lg:before:w-8">
          <AllFiltersSheet tab={tab} total={total} {...filters} />
        </div>
        )}

        {tab === 'businesses' && (
          <button
            type="button"
            aria-pressed={professionals}
            onClick={() => setParam('type', professionals ? '' : BAR_COLLECTION_TYPE)}
            className={quickPillClass(professionals)}
          >
            <Briefcase className="size-4" aria-hidden="true" />
            Professionals
          </button>
        )}

        {tab === 'businesses' && (
          <button
            type="button"
            aria-pressed={productsServices}
            onClick={() =>
              setParam('location_type', toggleProductsServices(locationTypes).join(','))
            }
            className={quickPillClass(productsServices)}
          >
            <ShoppingBag className="size-4" aria-hidden="true" />
            Products & Services
          </button>
        )}

        {nearMeButton}

        {tab === 'businesses' && (
          <>
            <button
              type="button"
              aria-pressed={openNow}
              onClick={() => setParam('open_now', openNow ? '' : '1')}
              className={quickPillClass(openNow)}
            >
              <Clock className="size-4" aria-hidden="true" />
              Open Now
            </button>
            <QuickMenu
              label={HOW_YOU_GET_IT_TITLE}
              count={activeHowYouGetIt(locationTypes).length}
              panelLabel={HOW_YOU_GET_IT_TITLE}
            >
              {() =>
                HOW_YOU_GET_IT.map(({ id, label }) => (
                  <MenuOption
                    key={id}
                    checked={isHowYouGetItOn(locationTypes, id)}
                    onToggle={() =>
                      setParam('location_type', toggleHowYouGetIt(locationTypes, id).join(','))
                    }
                  >
                    {label}
                  </MenuOption>
                ))
              }
            </QuickMenu>
          </>
        )}

        {tab === 'creators' && (
          <>
            {creatorMenus.map(({ key, group }) => (
              <QuickMenu
                key={key}
                label={key === 'niche' ? 'Niche' : 'Platform'}
                count={group.values.filter((v) => attrs.includes(v.slug)).length}
                panelLabel={group.name}
              >
                {() =>
                  group.values.map((v) => (
                    <MenuOption
                      key={v.id}
                      checked={attrs.includes(v.slug)}
                      onToggle={() => toggleCsv('attrs', v.slug)}
                    >
                      {v.name}
                    </MenuOption>
                  ))
                }
              </QuickMenu>
            ))}
            <button
              type="button"
              aria-pressed={partners}
              onClick={() => setParam('partners', partners ? '' : '1')}
              className={quickPillClass(partners)}
            >
              <Handshake className="size-4" aria-hidden="true" />
              Open to Partnerships
            </button>
          </>
        )}

        {tab === 'events' && (
          <button
            type="button"
            aria-pressed={isHowYouGetItOn(locationTypes, 'online')}
            onClick={() => setParam('location_type', toggleHowYouGetIt(locationTypes, 'online').join(','))}
            className={quickPillClass(isHowYouGetItOn(locationTypes, 'online'))}
          >
            <Wifi className="size-4" aria-hidden="true" />
            Online
          </button>
        )}
      </div>

      {isLocateFailure(state) && (
        <p role="status" className="font-subhead text-sm text-charcoal">
          {BAR_FAILURE_COPY[state]}
        </p>
      )}

      {/* A new member's Tune chips stand in for these. */}
      {row.length > 0 && !tune?.tuning && (
        <div
          role="group"
          aria-label={tab === 'creators' ? 'Kinds of creator' : 'Categories'}
          className={cn(swipeRow, categoriesFrom === 'lg' && 'max-lg:hidden')}
        >
          {chips.map((c) => {
            // A group pill (a Businesses group, or Photography on Creators) is
            // on while it or one of its kinds is picked; a craft, while it is.
            const on = activeGroup?.id === c.id || activeSlug === c.slug
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={on}
                onClick={() => pickCategory(on && activeGroup && activeSlug !== c.slug ? activeSlug! : c.slug)}
                className={cn(quickPillClass(on), !filters.refresh && 'min-h-10')}
              >
                {mine.includes(c.slug) && (
                  <>
                    <Heart className={cn('size-4', !on && 'text-amber')} aria-hidden="true" />
                    <span className="sr-only">Your Interest: </span>
                  </>
                )}
                {c.name}
                {on && <X className="size-4" aria-hidden="true" />}
              </button>
            )
          })}
        </div>
      )}

      {((subs.length > 0 && activeGroup) || cuisines.length > 0) && (
        <div
          role="group"
          aria-label={activeGroup ? `Kinds of ${activeGroup.name}` : 'Cuisine'}
          className={cn(swipeRow, categoriesFrom === 'lg' && 'max-lg:hidden')}
        >
          {cuisine && cuisines.length > 0 && (
            <QuickMenu
              label={cuisine.name}
              count={cuisines.filter((v) => attrs.includes(v.slug)).length}
              panelLabel={cuisine.name}
            >
              {() =>
                cuisines.map((v) => (
                  <MenuOption
                    key={v.id}
                    checked={attrs.includes(v.slug)}
                    onToggle={() => toggleCsv('attrs', v.slug)}
                  >
                    {v.name}
                  </MenuOption>
                ))
              }
            </QuickMenu>
          )}
          {activeGroup && subs.map((c) => {
            const on = activeSlug === c.slug
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={on}
                // Off again goes back up to the whole group, not to nothing.
                onClick={() => setCategory(on ? activeGroup.slug : c.slug)}
                className={cn(
                  'inline-flex',
                  filters.refresh ? 'min-h-11' : 'min-h-10',
                  'shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 font-subhead text-sm transition-colors',
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber',
                  on
                    ? 'bg-pale-lavender font-semibold text-brand-black ring-1 ring-brand-black'
                    : 'text-charcoal hover:bg-pale-lavender hover:text-brand-black'
                )}
              >
                {c.name}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

/**
 * The Quick Bar's shape while the results load: the same rows at the same
 * heights, so nothing under it jumps when the bar arrives (ticket 272 rule).
 */
export function QuickBarSkeleton({
  tab,
  categoriesFrom,
  refresh = false,
  exact = false,
  categories = true,
}: {
  tab: DiscoverTab
  categoriesFrom?: 'lg'
  /** Discover refresh (ticket 434): the category row is 44px tall. */
  refresh?: boolean
  /** The real rows' height to the pixel, so nothing under the bar moves (ticket 443). */
  exact?: boolean
  /** Off when a member's Tune chips will stand in for the category row (ticket 444). */
  categories?: boolean
}) {
  const pill = 'h-11 shrink-0 rounded-full bg-pale-lavender'
  return (
    <div className="flex flex-col gap-1.5 pt-1.5 pb-2 md:gap-2 md:pt-2 md:pb-3" aria-hidden="true">
      <div className={cn('flex gap-2 overflow-hidden', exact && 'pb-1')}>
        {!refresh && <div className={`${pill} w-36`} />}
        {tab === 'businesses' && <div className={`${pill} w-40`} />}
        {tab === 'businesses' && <div className={`${pill} w-52`} />}
        <div className={`${pill} w-28`} />
        <div className={`${pill} w-32`} />
        <div className={`${pill} w-40`} />
      </div>
      {tab !== 'events' && categories && (
        <div className={cn('flex gap-2 overflow-hidden', exact && 'pb-1', categoriesFrom === 'lg' && 'max-lg:hidden')}>
          {[24, 32, 28, 36, 24, 30].map((w, i) => (
            <div key={i} className={cn(refresh ? 'h-11' : 'h-10', 'shrink-0 rounded-full bg-pale-lavender')} style={{ width: w * 4 }} />
          ))}
        </div>
      )}
    </div>
  )
}
