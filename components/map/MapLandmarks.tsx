'use client'

import { useEffect, useState, type RefObject } from 'react'
import type { Map as MlMap } from 'maplibre-gl'

import { readLandmarks, sameLandmarks, type LandmarkMark } from '@/lib/map/landmarkCard'
import { LANDMARK_STORIES } from '@/lib/map/landmarkStories'
import { LANDMARKS, type LandmarkId } from '@/lib/map/landmarks'
import { panIntoView } from '@/lib/map/mapGroups'

interface Props {
  map: MlMap
  /** The map box, with the phone's sheet inside it. */
  boxRef: RefObject<HTMLElement | null>
  reduceMotion: boolean
  onOpen: (id: LandmarkId) => void
}

const SIZE = 44

/**
 * The landmarks in view, for a keyboard or a screen reader (ticket 461). They
 * are drawn on the canvas, where nothing can take focus, so each gets a
 * see-through button over it, as the groups do (MapGroups). The mouse and
 * fingers still use the canvas underneath, where a business can win.
 */
export function MapLandmarks({ map, boxRef, reduceMotion, onOpen }: Props) {
  const [marks, setMarks] = useState<LandmarkMark[]>([])
  const [moving, setMoving] = useState(false)

  useEffect(() => {
    const rest = () => {
      const found = readLandmarks(map, boxRef.current)
      setMarks((prev) => (sameLandmarks(prev, found) ? prev : found))
      setMoving(false)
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

  /** One the keyboard lands on slides fully into the part of the map that shows. */
  function show(el: HTMLElement) {
    const box = boxRef.current
    if (!box || !el.matches(':focus-visible')) return
    const b = box.getBoundingClientRect()
    const floor = box.querySelector('[data-map-sheet]')?.getBoundingClientRect().top ?? b.bottom
    const by = panIntoView(el.getBoundingClientRect(), {
      left: b.left,
      top: b.top,
      right: b.right,
      bottom: Math.min(floor, b.bottom),
    })
    if (by) map.panBy(by, { duration: reduceMotion ? 0 : 200 })
  }

  if (marks.length === 0) return null
  return (
    <ul
      aria-label="Landmarks on the map"
      className="pointer-events-none absolute inset-0 z-10 m-0 list-none overflow-hidden p-0"
    >
      {marks.map(({ id, x, y }) => (
        <li key={id}>
          <button
            type="button"
            data-landmark={id}
            onClick={() => onOpen(id)}
            onFocus={(e) => show(e.currentTarget)}
            aria-label={`${LANDMARKS.find((l) => l.id === id)?.name}, ${LANDMARK_STORIES[id].label}`}
            style={{ left: x, top: y, width: SIZE, height: SIZE }}
            className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-transparent outline-none ${
              moving ? '' : 'focus-visible:shadow-[0_0_0_3px_#fff,0_0_0_6px_var(--color-ink)]'
            }`}
          />
        </li>
      ))}
    </ul>
  )
}
