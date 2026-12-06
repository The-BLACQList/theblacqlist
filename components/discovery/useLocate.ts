'use client'

import { useCallback, useState } from 'react'

import { useFacetParams } from '@/components/discovery/useFacetParams'
import { DEFAULT_RADIUS_MILES, roundCoord } from '@/lib/listings/location-params'

export type LocateState = 'idle' | 'locating' | 'denied' | 'unavailable' | 'unsupported'

/** The copy for each failure. Every one of them ends somewhere the visitor can go. */
export const LOCATE_FAILURE_COPY: Record<'denied' | 'unavailable' | 'unsupported', string> = {
  denied:
    'Location is turned off for this site. You can turn it back on in your browser settings, or pick a city below.',
  unavailable: 'We could not get your location just now. Try again, or pick a city below.',
  unsupported: 'This browser cannot share a location. Pick a city below instead.',
}

export function isLocateFailure(state: LocateState): state is 'denied' | 'unavailable' | 'unsupported' {
  return state === 'denied' || state === 'unavailable' || state === 'unsupported'
}

/**
 * Asks the browser where the visitor is and writes lat, lng and radius in one
 * navigation (the search schema rejects a partial location). Shared by Near Me
 * on the Quick Bar and Near You in All Filters (ticket 323), so both fail the
 * same way and say the same thing.
 */
export function useLocate() {
  const { setParams } = useFacetParams()
  const [state, setState] = useState<LocateState>('idle')

  const locate = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setState('unsupported')
      return
    }
    setState('locating')
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setState('idle')
        setParams({
          lat: String(roundCoord(pos.coords.latitude)),
          lng: String(roundCoord(pos.coords.longitude)),
          radius: String(DEFAULT_RADIUS_MILES),
        })
      },
      (err) => setState(err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable'),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 }
    )
  }, [setParams])

  const reset = useCallback(() => setState('idle'), [])

  return { state, locate, reset }
}
