'use client'

import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'

import type { LatLng } from '@/lib/map/distance'

const SharedPointContext = createContext<{
  point: LatLng | null
  setPoint: (point: LatLng | null) => void
}>({ point: null, setPoint: () => {} })

/**
 * The point someone shared with Use My Location on Discover (ticket 441),
 * rounded. It lives here, in the open page, and nowhere else: not in the
 * address, a cookie or the database. While it is set the cards can show miles.
 */
export function SharedPointProvider({ children }: { children: ReactNode }) {
  const [point, setPoint] = useState<LatLng | null>(null)
  const value = useMemo(() => ({ point, setPoint }), [point])
  return <SharedPointContext.Provider value={value}>{children}</SharedPointContext.Provider>
}

export const useSharedPoint = () => useContext(SharedPointContext)
