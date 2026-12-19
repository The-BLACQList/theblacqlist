'use client'

import { useEffect, useLayoutEffect, useRef } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'

import { buildMapStyle, SAND } from '@/components/map/mapStyle'
import { tileTemplate } from '@/lib/map/tileUrls'
import { pinSetKey, type PlacedStore } from '@/lib/marketplace/map/storeMap'

import { MAP_COPY } from './copy'
import { buildStorePin, setStorePinSelected, type StorePinParts } from './storePin'

// Ticket 406: the product map's canvas. It fits the pins once per set of pins
// and never flies or eases: selecting a store only swaps the pin's class.
// Grown out of 217's StoresMapCanvas.

const PIN_ZOOM = 14

function showUnavailable(container: HTMLElement) {
  const el = document.createElement('div')
  el.className = 'h-full w-full flex items-center justify-center'
  el.style.backgroundColor = SAND.ground
  const text = document.createElement('p')
  text.className = 'font-subhead text-xs text-charcoal-soft'
  text.textContent = MAP_COPY.unavailable
  el.append(text)
  container.replaceChildren(el)
}

export interface ProductMapCanvasProps {
  /** Stores with a point, in map order. */
  stores: Array<PlacedStore & { lat: number; lng: number }>
  selectedId: string | null
  onSelect: (id: string) => void
}

export function ProductMapCanvas({ stores, selectedId, onSelect }: ProductMapCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const pinsRef = useRef(new Map<string, StorePinParts>())
  const onSelectRef = useRef(onSelect)
  const selectedRef = useRef(selectedId)
  const key = pinSetKey(stores)
  useLayoutEffect(() => {
    onSelectRef.current = onSelect
    selectedRef.current = selectedId
  })

  useEffect(() => {
    const container = containerRef.current
    const first = stores[0]
    if (!container || !first) return

    const bounds = new maplibregl.LngLatBounds([first.lng, first.lat], [first.lng, first.lat])
    for (const s of stores) bounds.extend([s.lng, s.lat])

    let map: maplibregl.Map
    try {
      map = new maplibregl.Map({
        container,
        style: buildMapStyle(tileTemplate(window.location.origin, 'metros'), tileTemplate(window.location.origin, 'us')),
        ...(stores.length === 1
          ? { center: [first.lng, first.lat] as [number, number], zoom: PIN_ZOOM }
          : { bounds, fitBoundsOptions: { padding: 56, maxZoom: PIN_ZOOM } }),
        attributionControl: { compact: true },
        cooperativeGestures: true,
        dragRotate: false,
        pitchWithRotate: false,
      })
    } catch (err) {
      console.warn('[product-map] could not start:', err instanceof Error ? err.message : err)
      showUnavailable(container)
      return () => container.replaceChildren()
    }
    map.getCanvas().setAttribute('aria-hidden', 'true')
    map.touchZoomRotate.disableRotation()
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')

    // Other stores first, so one of the shopper's sits on top where they overlap.
    const ordered = [...stores].sort((a, b) => Number(a.picked) - Number(b.picked))
    const pins = pinsRef.current
    const markers = ordered.map((s) => {
      const parts = buildStorePin(s, (id) => onSelectRef.current(id))
      setStorePinSelected(parts, s.id === selectedRef.current)
      pins.set(s.id, parts)
      return new maplibregl.Marker({ element: parts.root, anchor: 'top-left' }).setLngLat([s.lng, s.lat]).addTo(map)
    })
    map.on('error', (e) => {
      console.warn('[product-map] style/tile error:', e?.error?.message ?? e)
    })
    return () => {
      for (const m of markers) m.remove()
      pins.clear()
      map.remove()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  useEffect(() => {
    for (const [id, parts] of pinsRef.current) setStorePinSelected(parts, id === selectedId)
  }, [selectedId, key])

  return <div ref={containerRef} className="h-full w-full" />
}
