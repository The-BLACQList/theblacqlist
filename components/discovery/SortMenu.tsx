'use client'

import Link from 'next/link'

import { SORT_OPTIONS, DISTANCE_SORT_OPTION } from '@/lib/listings/facets'
import { useFacetParams } from '@/components/discovery/useFacetParams'
import { MenuOption, QuickMenu } from '@/components/discovery/QuickMenu'
import { parseLocationFromQuery } from '@/lib/listings/location-params'
import { sortLabel } from '@/lib/listings/quickBar'

/**
 * "Sort: Best Match ▾" on the results line (ticket 323). It replaces the
 * select beside the old sidebar, and it now holds How Ranking Works: the one
 * site-wide ranking disclosure sits with the control that orders the list
 * (founder pick, Quick Bar plan). The footer link stays too.
 *
 * `byDate`: with no sort picked this list goes by date (Events, ticket 446),
 * so the first choice says that and not Best Match.
 */
export function SortMenu({ refresh = false, byDate = false }: { refresh?: boolean; byDate?: boolean }) {
  // The button keeps its 44px target, but takes only a text line of height on
  // the results line (the -my-3), so the first card starts higher on a phone.
  const { searchParams, setParam } = useFacetParams()
  const current = searchParams.get('sort') ?? 'relevance'

  // Nearest only once a usable location is in the URL, parsed the same
  // all-or-nothing way the server parses it. Without coordinates the server
  // drops sort=distance, so offering it would be a control that does nothing.
  const hasLocation = parseLocationFromQuery((key) => searchParams.get(key)) !== null
  const options = hasLocation ? [...SORT_OPTIONS, DISTANCE_SORT_OPTION] : SORT_OPTIONS
  const nameOf = (value: string, label: string) =>
    byDate && value === 'relevance' ? 'Soonest' : sortLabel(value, label)
  const currentOption = options.find((o) => o.value === current) ?? SORT_OPTIONS[0]!

  return (
    <QuickMenu
      plain
      className="-my-3"
      label={
        refresh
          ? nameOf(currentOption.value, currentOption.label)
          : `Sort: ${nameOf(currentOption.value, currentOption.label)}`
      }
      spokenPrefix={refresh ? 'Sort: ' : undefined}
      panelLabel="Sort Results"
    >
      {(close) => (
        <>
          {options.map((o) => (
            <MenuOption
              key={o.value}
              role="radio"
              checked={o.value === currentOption.value}
              onToggle={() => {
                setParam('sort', o.value === 'relevance' ? '' : o.value)
                close()
              }}
            >
              {nameOf(o.value, o.label)}
            </MenuOption>
          ))}
          <div className="mt-1 border-t border-charcoal/10 px-3 pt-2 pb-1">
            <Link
              href="/how-ranking-works"
              className={`inline-flex min-h-11 items-center font-subhead text-sm font-semibold text-amber underline-offset-2 ${refresh ? 'underline' : 'hover:underline'} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber`}
            >
              How Ranking Works
            </Link>
          </div>
        </>
      )}
    </QuickMenu>
  )
}
