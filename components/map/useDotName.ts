import { useEffect } from 'react'
import * as maplibregl from 'maplibre-gl'
import type { Map as MlMap } from 'maplibre-gl'
import type { MapListing } from '@/lib/map/types'

/**
 * The name beside a selected dot (ticket 439), as a pin has. Phones only: on a
 * computer the preview card beside the dot names it. The card in the sheet
 * already says the name aloud, so this one is only for the eye.
 */
export function useDotName(map: MlMap | null, listing: MapListing | null) {
  useEffect(() => {
    if (!map || !listing) return
    const element = document.createElement('div')
    element.className = 'blacq-dot-name'
    element.setAttribute('aria-hidden', 'true')
    const name = document.createElement('span')
    name.className = 'blacq-pin-name'
    name.textContent = listing.name
    element.appendChild(name)
    const marker = new maplibregl.Marker({ element }).setLngLat([listing.lng, listing.lat]).addTo(map)
    return () => {
      marker.remove()
    }
  }, [map, listing])
}
