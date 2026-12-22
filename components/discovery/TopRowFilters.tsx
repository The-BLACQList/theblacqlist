'use client'

import { createContext, useContext, useEffect, useState } from 'react'
import { AllFiltersSheet } from '@/components/discovery/AllFiltersSheet'
import type { FacetSidebarProps } from '@/components/discovery/FacetSidebar'
import type { DiscoverTab } from '@/lib/listings/kind'

/** What the filter sheet shows, once the search has answered. */
export type TopRowFilterData = Omit<FacetSidebarProps, 'tab' | 'className' | 'refresh'> & {
  total: number
}

const DataContext = createContext<TopRowFilterData | null>(null)
const SetContext = createContext<((data: TopRowFilterData) => void) | null>(null)

/**
 * Discover's top row (ticket 437) is on the page before the search answers,
 * and its Filters button needs the answer: the counts and the total. The
 * results hand them up through here, so nothing is asked for twice and the
 * row never waits.
 */
export function TopRowFiltersProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<TopRowFilterData | null>(null)
  return (
    <SetContext.Provider value={setData}>
      <DataContext.Provider value={data}>{children}</DataContext.Provider>
    </SetContext.Provider>
  )
}

/** Sits with the results and hands their filter data up to the row. Draws nothing. */
export function TopRowFiltersData({ data }: { data: TopRowFilterData }) {
  const set = useContext(SetContext)
  useEffect(() => set?.(data), [set, data])
  return null
}

interface TopRowFiltersProps {
  tab: DiscoverTab
  /** The map passes its own answer; Discover's comes from TopRowFiltersData. */
  data?: TopRowFilterData | null
  /** The city lives elsewhere on this page (the route, the map's own picker). */
  hideCityFilter?: boolean
  /** Above the filters: the phone map's Businesses, Creators and Events. */
  lead?: React.ReactNode
}

const EMPTY: TopRowFilterData = { total: 0, groups: [], counts: {} as TopRowFilterData['counts'] }

/**
 * The Filters button in the top row (ticket 437): an icon on phones, icon and
 * word from `md`. It has its place and its number, read from the address,
 * from the first paint; the sheet fills in when the answer lands.
 */
export function TopRowFilters({ tab, data, hideCityFilter, lead }: TopRowFiltersProps) {
  const handedUp = useContext(DataContext)
  const answer = data === undefined ? handedUp : data
  return (
    <AllFiltersSheet
      {...(answer ?? EMPTY)}
      tab={tab}
      hideCityFilter={hideCityFilter}
      refresh
      row
      pending={!answer}
      lead={lead}
    />
  )
}
