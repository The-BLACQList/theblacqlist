import { CitySheet } from '@/components/discovery/place/CitySheet'
import { JumpToAll } from '@/components/discovery/place/JumpToAll'
import { PlaceBar } from '@/components/discovery/place/PlaceBar'
import type { ActiveCity } from '@/lib/account/homePlace'
import { discoverPerson } from '@/lib/discover/person'
import type { DiscoverCity } from '@/lib/discover/place'

const forSheet = ({ name, slug, state_code, lat, lng }: ActiveCity): DiscoverCity => ({ name, slug, state_code, lat, lng })

/**
 * The place line (ticket 441): the city Discover opens on, and Change. In its
 * own Suspense boundary, so the list never waits for it. It never filters the
 * list. `jump` is off once a search or filter makes the list something other
 * than All Businesses.
 */
export async function DiscoverPlaceLine({ jump }: { jump: boolean }) {
  const { userId, home, city, cities: active } = await discoverPerson()
  const cities: DiscoverCity[] = active.map(forSheet)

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
      {jump && <JumpToAll />}
    </PlaceBar>
  )
}
