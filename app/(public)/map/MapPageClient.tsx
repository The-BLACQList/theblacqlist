'use client'

import dynamic from 'next/dynamic'

import type { MapOpening } from '@/components/map/MapExplore'

// MapLibre stays out of the initial bundle (LCI perf guardrails);
// the loading state holds the layout while the map chunk streams in.
const MapExplore = dynamic(
  () => import('@/components/map/MapExplore').then((m) => m.MapExplore),
  {
    ssr: false,
    loading: () => <MapLoading />,
  }
)

export function MapLoading() {
  return (
    <div
      className="h-[calc(100dvh_-_3.5rem)] md:h-[calc(100dvh_-_4rem)] bg-pale-lavender flex items-center justify-center"
      role="status"
      aria-label="Loading the map"
    >
      <p className="font-subhead text-sm text-charcoal-soft">Loading the map…</p>
    </div>
  )
}

/**
 * `refresh`: the Discover and Map Refresh flag, read on the server (ticket 434).
 * `openOn`: the person's city, for where the map opens and nothing else (446).
 */
export function MapPageClient({ refresh = false, openOn = null }: { refresh?: boolean; openOn?: MapOpening | null }) {
  return <MapExplore refresh={refresh} openOn={openOn} />
}
