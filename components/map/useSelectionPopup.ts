import { useEffect, useRef } from 'react'
import * as maplibregl from 'maplibre-gl'
import type { Map as MlMap } from 'maplibre-gl'
import { buildPopupContent } from '@/components/map/popupContent'
import { popupAnchor, popupOffset } from '@/lib/map/popupOffset'
import type { MapListing } from '@/lib/map/types'

interface Options {
  map: MlMap | null
  listing: MapListing | null
  /** A claimed page is a square standing above its point; any other a dot. */
  mark: 'tile' | 'dot'
  /** Phones show the selection in the sheet instead of a card on the map. */
  enabled: boolean
  onClose: () => void
  /** Discover refresh (ticket 434): the button says "View Page". */
  refresh?: boolean
}

/** The preview card beside the selected pin (desktop). */
export function useSelectionPopup({ map, listing, mark, enabled, onClose, refresh = false }: Options) {
  const popupRef = useRef<maplibregl.Popup | null>(null)
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!map) return
    // Null the ref *before* removing: Popup.remove() fires 'close' synchronously,
    // and the guarded handler below must see a cleared ref or it would clear the
    // selection out from under the effect that is opening the next card.
    const previous = popupRef.current
    popupRef.current = null
    previous?.remove()
    if (!enabled || !listing) return

    const point = map.project([listing.lng, listing.lat])
    const { clientWidth, clientHeight } = map.getContainer()
    const popup = new maplibregl.Popup({
      anchor: popupAnchor(point.x, point.y, clientWidth, clientHeight),
      offset: popupOffset(mark, refresh),
      closeButton: true,
      closeOnClick: false,
      maxWidth: 'none',
      className: 'blacq-map-popup-wrap',
    })
      .setLngLat([listing.lng, listing.lat])
      .setDOMContent(buildPopupContent(listing, refresh))
      .addTo(map)
    popupRef.current = popup
    // Guarded: only a genuine user close (the x or a bare-map click) deselects.
    popup.on('close', () => {
      if (popupRef.current === popup) close.current()
    })
    if (!refresh) return
    // Ticket 439: Escape closes the card, and the keyboard goes back to the pin
    // it opened from, or to the business's card in the list when it is a dot.
    const element = popup.getElement()
    const leave = () => {
      popup.remove()
      window.setTimeout(() => {
        const id = CSS.escape(listing.id)
        document
          .querySelector<HTMLElement>(`[data-pin="${id}"] button, [data-listing-id="${id}"] button`)
          ?.focus({ preventScroll: true })
      }, 0)
    }
    element.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      leave()
    })
    // `detail` is 0 when a key, not the mouse, pressed the close button.
    element.querySelector('.maplibregl-popup-close-button')?.addEventListener('click', (e) => {
      if ((e as MouseEvent).detail === 0) leave()
    })
  }, [map, listing, mark, enabled, refresh])

  useEffect(() => {
    return () => {
      const popup = popupRef.current
      popupRef.current = null
      popup?.remove()
    }
  }, [])
}
