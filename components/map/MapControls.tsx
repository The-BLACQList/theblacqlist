'use client'

import { LocateFixed, Minus, Plus } from 'lucide-react'

interface Props {
  onZoomIn: () => void
  onZoomOut: () => void
  onLocate: () => void
}

const BTN =
  'flex size-11 items-center justify-center bg-white text-ink hover:bg-off-white focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-amber'

/**
 * The phone's controls (ticket 434): Near me where it has always been, then
 * zoom under it, for anyone who can't pinch. Top right keeps them off the
 * sheet, the map credit and Ask Cue. A sideways phone has no height for a
 * stack, so there they sit in one row; with the sheet open on a short screen
 * they step aside, and an open sheet always hides the zoom it would cover
 * (app/globals.css).
 */
export function MapPhoneControls({ onZoomIn, onZoomOut, onLocate }: Props) {
  return (
    <div
      role="group"
      aria-label="Map controls"
      className="absolute right-3 top-3 z-20 flex flex-col gap-2 map-tiny:right-2 map-tiny:flex-row map-tiny:gap-1.5"
    >
      <button
        type="button"
        onClick={onLocate}
        aria-label="Near me, use my location"
        data-map-locate=""
        className="flex size-11 items-center justify-center rounded-full bg-white text-ink shadow-[0_6px_20px_rgba(29,28,29,0.2)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
      >
        <LocateFixed className="size-5" aria-hidden="true" />
      </button>
      <div
        data-map-zoom=""
        className="flex flex-col overflow-hidden rounded-[22px] bg-white shadow-[0_6px_20px_rgba(29,28,29,0.2)] map-tiny:flex-row"
      >
        <button type="button" onClick={onZoomIn} aria-label="Zoom in" className={`${BTN} rounded-t-[22px] map-tiny:rounded-l-[22px] map-tiny:rounded-tr-none`}>
          <Plus className="size-5" aria-hidden="true" />
        </button>
        <span aria-hidden="true" className="block h-px bg-hairline map-tiny:h-auto map-tiny:w-px" />
        <button type="button" onClick={onZoomOut} aria-label="Zoom out" className={`${BTN} rounded-b-[22px] map-tiny:rounded-r-[22px] map-tiny:rounded-bl-none`}>
          <Minus className="size-5" aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}

/** Zoom in and out. The computer map's, and the listing page's own map (ticket 440). */
export function MapZoom({ onZoomIn, onZoomOut }: Pick<Props, 'onZoomIn' | 'onZoomOut'>) {
  return (
    <div className="overflow-hidden rounded-xl shadow-[0_6px_20px_rgba(29,28,29,0.2)]">
      <button type="button" onClick={onZoomIn} aria-label="Zoom in" className={BTN}>
        <Plus className="size-5" aria-hidden="true" />
      </button>
      <span aria-hidden="true" className="block h-px bg-hairline" />
      <button type="button" onClick={onZoomOut} aria-label="Zoom out" className={BTN}>
        <Minus className="size-5" aria-hidden="true" />
      </button>
    </div>
  )
}

/** Desktop zoom and locate controls, bottom-right of the map. */
export function MapControls({ onZoomIn, onZoomOut, onLocate }: Props) {
  return (
    <div
      role="group"
      aria-label="Map controls"
      className="absolute bottom-8 right-4 z-20 flex flex-col gap-2"
    >
      <MapZoom onZoomIn={onZoomIn} onZoomOut={onZoomOut} />
      <button
        type="button"
        onClick={onLocate}
        aria-label="Near me, use my location"
        className={`${BTN} rounded-xl shadow-[0_6px_20px_rgba(29,28,29,0.2)]`}
      >
        <LocateFixed className="size-5" aria-hidden="true" />
      </button>
    </div>
  )
}
