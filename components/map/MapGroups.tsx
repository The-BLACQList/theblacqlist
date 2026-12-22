'use client'

import { useEffect, useRef, useState, type RefObject } from 'react'
import type { GeoJSONSource, Map as MlMap } from 'maplibre-gl'

import { panIntoView, readGroups, sameGroups, type MapGroup } from '@/lib/map/mapGroups'

interface Props {
  map: MlMap | null
  /** The map box, with the phone's sheet inside it. */
  boxRef: RefObject<HTMLElement | null>
  reduceMotion: boolean
  /** Called as a group opens, so the list offers the way back too. */
  onOpen: () => void
  /** Back to the view before the group; null when there is none. */
  onBack: (() => void) | null
}

/**
 * The groups, for a keyboard or a screen reader (ticket 439). The map draws
 * them on a canvas, where nothing can be focused, so each one in view gets a
 * see-through button over it. The mouse still uses the canvas underneath.
 *
 * Enter opens a group and moves to the first pin or group inside it, or to the
 * list when only dots are left (single dots are reached through the list).
 * Escape goes back out. It reads the map only when the map comes to rest, so
 * dragging and zooming cost nothing.
 */
export function MapGroups({ map, boxRef, reduceMotion, onOpen, onBack }: Props) {
  const [groups, setGroups] = useState<MapGroup[]>([])
  const [moving, setMoving] = useState(false)
  const [said, setSaid] = useState('')
  const listRef = useRef<HTMLUListElement>(null)
  /** What to focus once the map rests: what a group opened to, or the group left. */
  const next = useRef<'inside' | { lng: number; lat: number } | null>(null)
  const opened = useRef<{ lng: number; lat: number } | null>(null)

  useEffect(() => {
    if (!map) return
    const rest = () => {
      const found = readGroups(map, boxRef.current)
      setGroups((prev) => (sameGroups(prev, found) ? prev : found))
      setMoving(false)
      if (!next.current) return
      // After the pins for this view are drawn, which waits on the same event.
      window.setTimeout(() => {
        const target = next.current
        next.current = null
        const box = boxRef.current
        if (!target || !box) return
        if (target !== 'inside') {
          const same = found.find((g) => Math.abs(g.lng - target.lng) < 1e-6 && Math.abs(g.lat - target.lat) < 1e-6)
          const button = same && listRef.current?.querySelector<HTMLElement>(`[data-group="${same.id}"]`)
          ;(button ?? listHeading())?.focus({ preventScroll: true })
          setSaid('Back to the view before.')
          return
        }
        const marks = [...box.querySelectorAll<HTMLElement>('.blacq-pin-btn, [data-group]')].filter((el) => inside(el, box))
        ;(marks[0] ?? listHeading())?.focus({ preventScroll: true })
        setSaid(
          marks.length > 0
            ? 'Group opened. Press Escape to go back.'
            : 'Group opened. Its businesses are in this list. Press Escape to go back.'
        )
      }, 60)
    }
    const move = () => setMoving(true)
    map.on('idle', rest)
    map.on('movestart', move)
    map.triggerRepaint() // It may already be at rest.
    return () => {
      map.off('idle', rest)
      map.off('movestart', move)
    }
  }, [map, boxRef])

  // A pin or group the keyboard lands on slides fully into the part that shows.
  useEffect(() => {
    const box = boxRef.current
    if (!map || !box) return
    const show = (e: FocusEvent) => {
      const el = e.target instanceof Element ? e.target.closest('.blacq-pin-btn, [data-group]') : null
      if (!el?.matches(':focus-visible')) return
      const m = el.getBoundingClientRect()
      const b = box.getBoundingClientRect()
      const floor = box.querySelector('[data-map-sheet]')?.getBoundingClientRect().top ?? b.bottom
      const by = panIntoView(m, { left: b.left, top: b.top, right: b.right, bottom: Math.min(floor, b.bottom) })
      if (by) map.panBy(by, { duration: reduceMotion ? 0 : 200 })
    }
    box.addEventListener('focusin', show)
    return () => box.removeEventListener('focusin', show)
  }, [map, boxRef, reduceMotion])

  // Escape on a pin, a group or the list's heading goes back out of the group.
  useEffect(() => {
    if (!onBack) return
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || !opened.current) return
      const on = e.target instanceof Element ? e.target : null
      if (!on?.closest('.blacq-pin-btn, [data-group], [data-map-list-heading]')) return
      e.preventDefault()
      next.current = opened.current
      opened.current = null
      onBack()
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [onBack])

  async function open(group: MapGroup) {
    const source = map?.getSource('listings') as GeoJSONSource | undefined
    if (!map || !source) return
    let zoom: number
    try {
      zoom = await source.getClusterExpansionZoom(group.id)
    } catch {
      return // The pins changed under it; the next rest draws the new groups.
    }
    onOpen()
    // From the first group in, so one Escape returns to where they started.
    if (!onBack || !opened.current) opened.current = { lng: group.lng, lat: group.lat }
    next.current = 'inside'
    const view = { center: [group.lng, group.lat] as [number, number], zoom }
    if (reduceMotion) map.jumpTo(view)
    else map.easeTo(view)
  }

  return (
    <>
      <ul ref={listRef} aria-label="Groups on the map" className="pointer-events-none absolute inset-0 z-10 m-0 list-none overflow-hidden p-0">
        {groups.map((g) => (
          <li key={g.id}>
            <button
              type="button"
              data-group={g.id}
              onClick={() => open(g)}
              aria-label={`Open Group of ${g.count.toLocaleString('en-US')} Businesses`}
              style={{ left: g.x, top: g.y, width: g.size, height: g.size }}
              className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-transparent outline-none ${
                moving ? '' : 'focus-visible:shadow-[0_0_0_3px_#fff,0_0_0_6px_var(--color-ink)]'
              }`}
            />
          </li>
        ))}
      </ul>
      <p role="status" className="sr-only">
        {said}
      </p>
    </>
  )
}

/** The heading of the list on screen: the panel's, or the phone sheet's. */
function listHeading(): HTMLElement | null {
  return (
    [...document.querySelectorAll<HTMLElement>('[data-map-list-heading]')].find((el) => el.offsetParent !== null) ?? null
  )
}

/** The mark's middle is on the part of the map that shows. */
function inside(el: HTMLElement, box: HTMLElement): boolean {
  const r = el.getBoundingClientRect()
  const b = box.getBoundingClientRect()
  const sheet = box.querySelector('[data-map-sheet]')?.getBoundingClientRect()
  const [x, y] = [r.left + r.width / 2, r.top + r.height / 2]
  return x >= b.left && x <= b.right && y >= b.top && y <= (sheet?.top ?? b.bottom)
}
