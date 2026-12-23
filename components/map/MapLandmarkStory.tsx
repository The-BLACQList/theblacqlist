'use client'

import { useEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import * as maplibregl from 'maplibre-gl'
import type { Map as MlMap } from 'maplibre-gl'

import { LandmarkCard } from '@/components/map/LandmarkCard'
import { followOffset } from '@/lib/map/followOffset'
import type { NearbyListing } from '@/lib/map/landmarkCard'
import type { Landmark } from '@/lib/map/landmarks'
import { panIntoView } from '@/lib/map/mapGroups'
import { popupAnchor, popupOffset } from '@/lib/map/popupOffset'
import type { MapListing } from '@/lib/map/types'

interface Props {
  map: MlMap
  landmark: Landmark
  nearby: readonly NearbyListing[]
  /** The map box; the phone's bar and sheets are found inside it. */
  boxRef: RefObject<HTMLElement | null>
  reduceMotion: boolean
  refresh: boolean
  onListing: (listing: MapListing) => void
  onClose: () => void
}

/** The card's width with its gap from the diamond, and about half its height: where it opens. */
const CARD_WIDTH = 340
const HALF_CARD = 230
/** The map credit's strip along the bottom, which the card stays above. */
const CREDIT = 24

/**
 * A landmark's story, where a business card opens: beside the diamond on a
 * computer, over the bottom sheet on a phone (ticket 461). Give it the
 * landmark's id as its key, so another landmark is a new card.
 */
export function MapLandmarkStory({ isDesktop, ...props }: Props & { isDesktop: boolean }) {
  const { map, landmark, boxRef, onClose } = props
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  }, [onClose])

  // Dragging the place off the map closes its card.
  useEffect(() => {
    const gone = (e: { originalEvent?: unknown }) => {
      if (e.originalEvent && !map.getBounds().contains([landmark.lng, landmark.lat])) close.current()
    }
    map.on('moveend', gone)
    return () => {
      map.off('moveend', gone)
    }
  }, [map, landmark])

  // Escape closes it from the card or anywhere on the map, before anything
  // under it hears the key (MapGroups goes back out of a group on Escape).
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      const at = e.target instanceof Element ? e.target : null
      if (at !== document.body && !boxRef.current?.contains(at)) return
      e.preventDefault()
      close.current()
      backToLandmark(landmark.id)
    }
    document.addEventListener('keydown', key, true)
    return () => document.removeEventListener('keydown', key, true)
  }, [landmark, boxRef])

  return isDesktop ? <StoryPopup {...props} /> : <StorySheet {...props} />
}

function StoryPopup({ map, landmark, nearby, boxRef, reduceMotion, refresh, onListing, onClose }: Props) {
  const [node] = useState(() => document.createElement('div'))
  const cardRef = useRef<HTMLDivElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  }, [onClose])

  useEffect(() => {
    const point = map.project([landmark.lng, landmark.lat])
    const { clientWidth, clientHeight } = map.getContainer()
    if (cardRef.current) cardRef.current.style.maxHeight = `${clientHeight - 24 - CREDIT}px`
    const popup = new maplibregl.Popup({
      anchor: popupAnchor(point.x, point.y, clientWidth, clientHeight, CARD_WIDTH, HALF_CARD),
      offset: popupOffset('dot', refresh),
      closeButton: true,
      closeOnClick: false,
      focusAfterOpen: false,
      maxWidth: 'none',
      className: 'blacq-map-popup-wrap',
    })
      .setLngLat([landmark.lng, landmark.lat])
      .setDOMContent(node)
      .addTo(map)
    // Only a visitor's own close deselects; taking the card down here does not.
    let mine = false
    popup.on('close', () => {
      if (!mine) close.current()
    })
    // `detail` is 0 when a key, not the mouse, pressed the close button.
    popup
      .getElement()
      .querySelector('.maplibregl-popup-close-button')
      ?.addEventListener('click', (e) => {
        if ((e as MouseEvent).detail === 0) backToLandmark(landmark.id)
      })
    headingRef.current?.focus({ preventScroll: true })
    return () => {
      mine = true
      popup.remove()
    }
  }, [map, node, landmark, refresh])

  // A story is taller than a business card: slide the map when an edge would cut
  // it, and again if the businesses load, and add their rows, after it opened.
  const rows = nearby.length
  useEffect(() => {
    const box = boxRef.current?.getBoundingClientRect()
    const card = cardRef.current?.closest('.maplibregl-popup')?.getBoundingClientRect()
    if (!box || !card) return
    const { left, top, right, bottom } = box
    const by = panIntoView(card, { left, top, right, bottom: bottom - CREDIT }, 12)
    if (by) map.panBy(by, { duration: reduceMotion ? 0 : 200 })
  }, [map, landmark, rows, boxRef, reduceMotion])

  return createPortal(
    <div ref={cardRef} data-landmark-story={landmark.id} className="blacq-popup blacq-landmark">
      <LandmarkCard landmark={landmark} nearby={nearby} onListing={onListing} headingRef={headingRef} />
    </div>,
    node
  )
}

function StorySheet({ map, landmark, nearby, boxRef, reduceMotion, refresh, onListing, onClose }: Props) {
  const sheetRef = useRef<HTMLElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)

  // Ask Cue and the map credit ride above this sheet, as they do above the
  // businesses' one, and the landmark sits in the middle of the map left over.
  useEffect(() => {
    const [sheet, box] = [sheetRef.current, boxRef.current]
    if (!sheet || !box) return
    headingRef.current?.focus({ preventScroll: true })
    const root = document.documentElement
    const place = (animate: boolean) => {
      const at = sheet.getBoundingClientRect()
      const map_ = box.getBoundingClientRect()
      root.style.setProperty('--landmark-sheet-h', `${Math.round(at.height)}px`)
      const bar = box.querySelector('[data-map-phonebar]')?.getBoundingClientRect()
      const offset = followOffset(
        { mapTop: map_.top, mapBottom: map_.bottom, barBottom: bar?.bottom ?? null, sheetTop: at.top },
        'dot',
        refresh
      )
      map.easeTo({ center: [landmark.lng, landmark.lat], offset, ...(animate ? {} : { duration: 0 }) })
    }
    place(!reduceMotion)
    let first = true
    const observer = new ResizeObserver(() => {
      if (!first) place(false)
      first = false
    })
    observer.observe(sheet)
    return () => {
      observer.disconnect()
      root.style.removeProperty('--landmark-sheet-h')
    }
  }, [map, landmark, boxRef, reduceMotion, refresh])

  return (
    <section
      ref={sheetRef}
      data-landmark-story={landmark.id}
      data-landmark-sheet=""
      aria-label={landmark.name}
      className="absolute inset-x-0 bottom-0 z-30 flex max-h-[calc(100%-7rem)] flex-col rounded-t-[24px] bg-off-white shadow-[0_-8px_28px_rgba(29,28,29,0.18)]"
    >
      <div className="blacq-landmark overflow-y-auto px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-5">
        <LandmarkCard landmark={landmark} nearby={nearby} onListing={onListing} headingRef={headingRef} />
      </div>
      <button
        type="button"
        onClick={(e) => {
          onClose()
          if (e.detail === 0) backToLandmark(landmark.id)
        }}
        aria-label="Close"
        className="absolute right-2 top-2 flex size-11 items-center justify-center rounded-full bg-off-white text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-amber"
      >
        <X className="size-5" aria-hidden="true" />
      </button>
    </section>
  )
}

/** The keyboard goes back to the landmark it opened (MapLandmarks), or to the list's heading. */
function backToLandmark(id: string) {
  window.setTimeout(() => {
    const button = document.querySelector<HTMLElement>(`[data-landmark="${id}"]`)
    const heading = [...document.querySelectorAll<HTMLElement>('[data-map-list-heading]')].find((el) => el.offsetParent)
    ;(button ?? heading)?.focus({ preventScroll: true })
  }, 0)
}
