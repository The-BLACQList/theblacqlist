import type { ReactNode } from 'react'

import { CitySheet } from '@/components/discovery/place/CitySheet'
import { JumpToAll } from '@/components/discovery/place/JumpToAll'
import { PlaceBar } from '@/components/discovery/place/PlaceBar'
import { discoverPerson } from '@/lib/discover/person'
import { forSheet } from '@/lib/discover/place'

/**
 * The place line (ticket 441): the city Discover opens on, and Change, then a
 * member's interests (`children`, 444). It never filters the list. `jump` is off once a search or filter makes the list something other
 * than All Businesses.
 */
export async function DiscoverPlaceLine({ jump, children }: { jump: boolean; children?: ReactNode }) {
  const { userId, home, city, cities: active } = await discoverPerson()
  const cities = active.map(forSheet)

  return (
    <PlaceBar>
      {/* With no cities to offer (the read failed) there is nothing to change. */}
      {cities.length > 0 && (
        <CitySheet
          cities={cities}
          current={city && forSheet(city)}
          member={!userId ? 'visitor' : home?.hasPlace ? 'has_home' : 'no_home'}
          homeName={home?.city?.name ?? null}
        />
      )}
      {children}
      {jump && <JumpToAll />}
    </PlaceBar>
  )
}
