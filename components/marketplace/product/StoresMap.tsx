'use client'

import dynamic from 'next/dynamic'
import { useSyncExternalStore } from 'react'

import type { StorePin } from './StoresMapCanvas'
import { WHERE_COPY } from './copy'

// Ticket 217: the map loads only at 1024px and up, and only in the browser.
// A phone never downloads MapLibre for this page.

const Canvas = dynamic(() => import('./StoresMapCanvas').then((m) => m.StoresMapCanvas), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-[#f5f5f7] motion-reduce:animate-none" />,
})

const WIDE = '(min-width: 1024px)'

function subscribe(onChange: () => void): () => void {
  const mq = window.matchMedia(WIDE)
  mq.addEventListener('change', onChange)
  return () => mq.removeEventListener('change', onChange)
}

export function useWide(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(WIDE).matches,
    () => false
  )
}

export function StoresMap({ pins }: { pins: StorePin[] }) {
  const wide = useWide()
  if (!wide || pins.length === 0) return null
  return (
    <div
      role="region"
      aria-label={WHERE_COPY.map}
      data-testid="where-map"
      className="sticky top-24 h-[420px] overflow-hidden rounded-2xl ring-1 ring-charcoal/10"
    >
      <Canvas pins={pins} />
    </div>
  )
}
