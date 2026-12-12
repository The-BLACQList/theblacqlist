'use client'

import { useEffect, useRef } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'

import { buildMapStyle, SAND } from '@/components/map/mapStyle'
import { tileTemplate } from '@/lib/map/tileUrls'

// Ticket 217: the Where to Buy map, 1024px and up. Picked stores are filled,
// the others hollow. The view fits the pins once per set of pins and never
// flies: tapping a tab or a row doesn't move it.

export interface StorePin {
  id: string
  lat: number
  lng: number
  label: string
  picked: boolean
}

const PIN_ZOOM = 14

function pinElement(pin: StorePin): HTMLElement {
  const el = document.createElement('div')
  el.className = pin.picked
    ? 'size-4 rounded-full bg-brand-black ring-[3px] ring-gold shadow-md'
    : 'size-4 rounded-full bg-white ring-2 ring-brand-black shadow-md'
  el.setAttribute('role', 'img')
  el.setAttribute('aria-label', pin.label)
  el.title = pin.label
  return el
}

function showUnavailable(container: HTMLElement) {
  const el = document.createElement('div')
  el.className = 'h-full w-full flex items-center justify-center'
  el.style.backgroundColor = SAND.ground
  const text = document.createElement('p')
  text.className = 'font-subhead text-xs text-charcoal-soft'
  text.textContent = 'Map unavailable'
  el.append(text)
  container.replaceChildren(el)
}

export function StoresMapCanvas({ pins }: { pins: StorePin[] }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const key = pins.map((p) => `${p.id}:${p.lat}:${p.lng}:${p.picked ? 1 : 0}`).join('|')

  useEffect(() => {
    const container = containerRef.current
    const first = pins[0]
    if (!container || !first) return

    const bounds = new maplibregl.LngLatBounds([first.lng, first.lat], [first.lng, first.lat])
    for (const p of pins) bounds.extend([p.lng, p.lat])

    let map: maplibregl.Map
    try {
      map = new maplibregl.Map({
        container,
        style: buildMapStyle(tileTemplate(window.location.origin, 'metros'), tileTemplate(window.location.origin, 'us')),
        ...(pins.length === 1
          ? { center: [first.lng, first.lat] as [number, number], zoom: PIN_ZOOM }
          : { bounds, fitBoundsOptions: { padding: 40, maxZoom: PIN_ZOOM } }),
        attributionControl: { compact: true },
        cooperativeGestures: true,
        dragRotate: false,
        pitchWithRotate: false,
      })
    } catch (err) {
      console.warn('[stores-map] could not start:', err instanceof Error ? err.message : err)
      showUnavailable(container)
      return () => container.replaceChildren()
    }
    map.getCanvas().setAttribute('aria-hidden', 'true')
    map.touchZoomRotate.disableRotation()
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
    // Hollow pins first, so a picked store sits on top where they overlap.
    const ordered = [...pins].sort((a, b) => Number(a.picked) - Number(b.picked))
    const markers = ordered.map((p) => new maplibregl.Marker({ element: pinElement(p) }).setLngLat([p.lng, p.lat]).addTo(map))
    map.on('error', (e) => {
      console.warn('[stores-map] style/tile error:', e?.error?.message ?? e)
    })
    return () => {
      for (const m of markers) m.remove()
      map.remove()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return <div ref={containerRef} className="h-full w-full" />
}
