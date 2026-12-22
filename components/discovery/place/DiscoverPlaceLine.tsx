import { cookies } from 'next/headers'

import { CitySheet } from '@/components/discovery/place/CitySheet'
import { JumpToAll } from '@/components/discovery/place/JumpToAll'
import { PlaceBar } from '@/components/discovery/place/PlaceBar'
import { loadActiveCities } from '@/lib/account/homePlace'
import { memberHome } from '@/lib/account/memberReads'
import { DISCOVER_CITY_COOKIE, discoverPlace, type DiscoverCity } from '@/lib/discover/place'
import { createClient } from '@/lib/supabase/server'

/**
 * The place line (ticket 441): the city Discover opens on, and Change. In its
 * own Suspense boundary, so the list never waits for it. It never filters the
 * list. `jump` is off once a search or filter makes the list something other
 * than All Businesses.
 */
export async function DiscoverPlaceLine({ jump }: { jump: boolean }) {
  const [jar, supabase] = await Promise.all([cookies(), createClient()])
  const {
    data: { user },
  } = await supabase.auth.getUser()
  const [active, home] = await Promise.all([
    loadActiveCities(supabase),
    user ? memberHome(supabase, user.id) : Promise.resolve(null),
  ])
  const cities: DiscoverCity[] = (active ?? [])
    .map(({ name, slug, state_code, lat, lng }) => ({ name, slug, state_code, lat, lng }))
    .sort((a, b) => a.name.localeCompare(b.name))
  const place = discoverPlace({
    cookie: jar.get(DISCOVER_CITY_COOKIE)?.value,
    home: home?.city ?? null,
    cities,
  })

  return (
    <PlaceBar>
      {/* With no cities to offer (the read failed) there is nothing to change. */}
      {cities.length > 0 && (
        <CitySheet
          cities={cities}
          current={place?.city ?? null}
          member={!user ? 'visitor' : home?.hasPlace ? 'has_home' : 'no_home'}
          homeName={home?.city?.name ?? null}
        />
      )}
      {jump && <JumpToAll />}
    </PlaceBar>
  )
}
