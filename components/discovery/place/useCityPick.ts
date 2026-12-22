'use client'

import { useRef, useState, useTransition } from 'react'

import { useSharedPoint } from '@/components/discovery/place/SharedPoint'
import { pickDiscoverCityAction } from '@/lib/actions/discover/pickCity'
import { cityLabel, locateCity, type DiscoverCity, type LocateCityResult } from '@/lib/discover/place'
import type { LatLng } from '@/lib/map/distance'

export type CityNotice = Exclude<LocateCityResult['status'], 'found'> | { message: string }

/**
 * Picking a city, or finding one with Use My Location, for the city sheet
 * (ticket 441) and the Pick Your City box (445). The browser is asked for a
 * location only from `locate`, on a tap.
 */
export function useCityPick(
  cities: DiscoverCity[],
  {
    onPicked,
    replaced = false,
  }: {
    onPicked?: () => void
    /** What's on screen gives way to the place line after a pick, which then takes the focus. */
    replaced?: boolean
  } = {}
) {
  const [locating, setLocating] = useState(false)
  const [notice, setNotice] = useState<CityNotice | null>(null)
  const [said, setSaid] = useState('')
  // The page's own copy arrives a moment after the save, so what shows follows
  // the pick itself, and the sheet the home city it just became.
  const [picked, setPicked] = useState<DiscoverCity | null>(null)
  const [newHome, setNewHome] = useState<DiscoverCity | null>(null)
  const [saving, startSaving] = useTransition()
  const { setPoint, expectPlaceLine } = useSharedPoint()
  // A slow answer from the browser must not undo a pick made meanwhile.
  const asked = useRef(0)

  function reset() {
    asked.current++
    setLocating(false)
    setNotice(null)
  }

  function pick(city: DiscoverCity, how: 'list' | 'location', point: LatLng | null) {
    reset()
    // Before the save, since the new page can arrive along with its answer.
    if (replaced) expectPlaceLine(true)
    startSaving(async () => {
      const result = await pickDiscoverCityAction(city.slug, how).catch(() => ({
        error: 'We couldn’t save that. Please try again.',
      }))
      if ('error' in result) {
        expectPlaceLine(false)
        setNotice({ message: result.error })
        return
      }
      setPoint(point)
      setPicked(city)
      if (result.home === 'saved') setNewHome(city)
      const label = cityLabel(city)
      if (result.home === 'failed') {
        setNotice({ message: `We’re using ${label} for this visit, but couldn’t save it as your home city.` })
        return
      }
      setSaid(result.home === 'saved' ? `${label} is now your city, and your home city.` : `${label} is now your city.`)
      onPicked?.()
    })
  }

  async function locate() {
    const turn = ++asked.current
    setNotice(null)
    setLocating(true)
    const result = await locateCity(typeof navigator === 'undefined' ? undefined : navigator.geolocation, cities)
    if (turn !== asked.current) return
    setLocating(false)
    if (result.status === 'found') pick(result.city, 'location', result.point)
    else setNotice(result.status)
  }

  return { locating, saving, notice, said, picked, newHome, reset, pick, locate }
}
