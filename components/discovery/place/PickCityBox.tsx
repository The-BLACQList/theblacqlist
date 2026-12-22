'use client'

import { useEffect, useRef } from 'react'
import Link from 'next/link'
import { ArrowRight, LocateFixed } from 'lucide-react'

import { CitySheet } from '@/components/discovery/place/CitySheet'
import { CITY_CHIP, PickCityFrame } from '@/components/discovery/place/PickCityFrame'
import { useCityPick, type CityNotice } from '@/components/discovery/place/useCityPick'
import { cityLabel, citiesToAsk, ONLINE_PLACES_HREF, type DiscoverCity } from '@/lib/discover/place'
import { cn } from '@/lib/utils'

const LINK =
  'mt-1.5 inline-flex min-h-11 items-center gap-2 rounded-sm font-subhead text-sm font-semibold text-amber underline underline-offset-[3px] hover:text-brand-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ground'

/** What the box says after Use My Location or a save didn't work. The cities stay right there. */
function wordsFor(notice: CityNotice | null, count: number): { title?: string; line?: string } {
  if (!notice) return {}
  if (typeof notice === 'object') return { line: notice.message }
  switch (notice) {
    case 'far':
      return {
        title: `You’re Outside Our ${count} Cities`,
        line: 'Pick one to explore, or see places that sell online.',
      }
    case 'denied':
      return { line: 'Your browser isn’t sharing your location, so pick a city instead.' }
    case 'unsupported':
      return { line: 'Your browser can’t share a location, so pick a city instead.' }
    case 'unavailable':
      return { line: 'We couldn’t find your location just now. Try again, or pick a city.' }
  }
}

/**
 * The one question a visitor with no city gets on Discover (ticket 445). We
 * don't guess: nothing is asked of the browser, and no cookie is set, until
 * they tap. A pick swaps this box for the place line and the rows.
 */
export function PickCityBox({ cities }: { cities: DiscoverCity[] }) {
  const { locating, saving, notice, picked, pick, locate } = useCityPick(cities, { replaced: true })
  const heading = useRef<HTMLHeadingElement>(null)
  const busy = saving || picked !== null

  // The button they tapped may be gone, and the words above the cities are new.
  useEffect(() => {
    if (notice) heading.current?.focus({ preventScroll: true })
  }, [notice])

  return (
    <PickCityFrame {...wordsFor(notice, cities.length)} headingRef={heading}>
      <ul role="list" aria-label="Cities" className="mt-3 flex flex-wrap gap-2">
        {citiesToAsk(cities).map((city) => (
          <li key={city.slug}>
            <button
              type="button"
              aria-disabled={busy}
              onClick={() => !busy && pick(city, 'list', null)}
              className={CITY_CHIP}
            >
              {cityLabel(city)}
            </button>
          </li>
        ))}
        <li>
          <CitySheet cities={cities} current={null} member="visitor" homeName={null} more />
        </li>
      </ul>
      {notice === 'far' ? (
        <Link href={ONLINE_PLACES_HREF} className={LINK}>
          <ArrowRight className="size-[18px]" aria-hidden="true" />
          See Online Places
        </Link>
      ) : (
        notice !== 'denied' &&
        notice !== 'unsupported' && (
          <button
            type="button"
            aria-disabled={busy}
            onClick={() => !busy && void locate()}
            className={cn(LINK, 'aria-disabled:opacity-60')}
          >
            <LocateFixed className="size-[18px]" aria-hidden="true" />
            {locating ? 'Finding Your City…' : 'Use My Location'}
          </button>
        )
      )}
      <p role="status" className="sr-only">
        {locating && 'Finding your city.'}
        {saving && 'Getting places in your city.'}
      </p>
    </PickCityFrame>
  )
}
