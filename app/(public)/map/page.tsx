import type { Metadata } from 'next'
import { Suspense } from 'react'
import { MapLoading, MapPageClient } from '@/app/(public)/map/MapPageClient'
import { discoverForYouOn } from '@/lib/discover/flag'
import { mapOpeningCity } from '@/lib/discover/person'
import { isFeatureEnabled } from '@/lib/env'
import { TourWitness } from '@/components/tour/TourWitness'

export const metadata: Metadata = {
  title: 'Explore the Map',
  description:
    'Every Black-owned business on The BLACQList, pinned on a live map. Search, filter, and traverse your neighborhood.',
}

/**
 * The map explore page (MP-A "Full-Bleed Explorer" — Living Commerce Index).
 * Basemap tiles come from our own /api/map/tiles route (lib/map/tileUrls.ts).
 * If they fail the page still works: the drawer's list is the primary
 * surface and the canvas shows the plain ground.
 *
 * With Personalized Discover on (ticket 446) it opens on the person's city.
 * That moves the camera and nothing else: the pins, counts and results are the
 * same for everyone.
 */
async function MapOnTheirCity() {
  return <MapPageClient refresh openOn={await mapOpeningCity()} />
}

export default function MapPage() {
  return (
    <>
      {/* Tester Tour: opening the map is the whole step. Renders nothing and
          never throws (components/tour/TourWitness.tsx). */}
      <TourWitness step="map_opened" />
      {discoverForYouOn() ? (
        <Suspense fallback={<MapLoading />}>
          <MapOnTheirCity />
        </Suspense>
      ) : (
        <MapPageClient refresh={isFeatureEnabled('discoverRefresh')} />
      )}
    </>
  )
}
