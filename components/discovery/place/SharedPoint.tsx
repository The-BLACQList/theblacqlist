'use client'

import { createContext, useContext, useMemo, useRef, useState, type ReactNode } from 'react'

import type { LatLng } from '@/lib/map/distance'

const SharedPointContext = createContext<{
  point: LatLng | null
  setPoint: (point: LatLng | null) => void
  /** Pick Your City is about to be replaced by the place line, which should take the focus (ticket 445). */
  expectPlaceLine: (yes: boolean) => void
  /** Whether it was expected. Answers once. */
  placeLineExpected: () => boolean
}>({ point: null, setPoint: () => {}, expectPlaceLine: () => {}, placeLineExpected: () => false })

/**
 * The point someone shared with Use My Location on Discover (ticket 441),
 * rounded. It lives here, in the open page, and nowhere else: not in the
 * address, a cookie or the database. While it is set the cards can show miles.
 */
export function SharedPointProvider({ children }: { children: ReactNode }) {
  const [point, setPoint] = useState<LatLng | null>(null)
  const expected = useRef(false)
  const value = useMemo(
    () => ({
      point,
      setPoint,
      expectPlaceLine: (yes: boolean) => {
        expected.current = yes
      },
      placeLineExpected: () => {
        const was = expected.current
        expected.current = false
        return was
      },
    }),
    [point]
  )
  return <SharedPointContext.Provider value={value}>{children}</SharedPointContext.Provider>
}

export const useSharedPoint = () => useContext(SharedPointContext)
