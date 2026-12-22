'use client'

import { useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { ArrowRight, Check, LocateFixed, MapPin } from 'lucide-react'

import { useSharedPoint } from '@/components/discovery/place/SharedPoint'
import { useIsDesktop } from '@/components/discovery/useIsDesktop'
import { LOCATE_FAILURE_COPY } from '@/components/discovery/useLocate'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { pickDiscoverCityAction } from '@/lib/actions/discover/pickCity'
import {
  cityLabel,
  locateCity,
  ONLINE_PLACES_HREF,
  type DiscoverCity,
  type LocateCityResult,
} from '@/lib/discover/place'
import type { LatLng } from '@/lib/map/distance'
import { cn } from '@/lib/utils'

type Notice = Exclude<LocateCityResult['status'], 'found'> | { message: string }

interface CitySheetProps {
  cities: DiscoverCity[]
  current: DiscoverCity | null
  member: 'visitor' | 'no_home' | 'has_home'
  homeName: string | null
}

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber'

/** What a pick keeps, said before the pick. */
function keepsLine(member: CitySheetProps['member'], homeName: string | null): string {
  if (member === 'no_home') return 'The city you pick from the list also becomes your home city.'
  if (member === 'has_home')
    return homeName ? `This is just for this visit. Your home city stays ${homeName}.` : 'This is just for this visit.'
  return 'We’ll remember your city until you close your browser.'
}

/**
 * The city on the place line, and the sheet Change opens (ticket 441). The
 * browser is asked for a location only when someone taps Use My Location, and
 * every way that can fail leaves the city list right here to pick from.
 */
export function CitySheet({ cities, current: fromServer, member: memberAtLoad, homeName: homeAtLoad }: CitySheetProps) {
  const [open, setOpen] = useState(false)
  const [locating, setLocating] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [said, setSaid] = useState('')
  // The page's own copy arrives a moment after the save, so the line follows
  // the pick itself, and the sheet the home city it just became.
  const [picked, setPicked] = useState<DiscoverCity | null>(null)
  const [newHome, setNewHome] = useState<DiscoverCity | null>(null)
  const current = picked ?? fromServer
  const member = newHome ? 'has_home' : memberAtLoad
  const homeName = newHome?.name ?? homeAtLoad
  const [saving, startSaving] = useTransition()
  const isDesktop = useIsDesktop()
  const { setPoint } = useSharedPoint()
  // A slow answer from the browser must not undo a pick made meanwhile.
  const asked = useRef(0)

  function change(next: boolean) {
    asked.current++
    setLocating(false)
    setNotice(null)
    setOpen(next)
  }

  function pick(city: DiscoverCity, how: 'list' | 'location', point: LatLng | null) {
    asked.current++
    setLocating(false)
    setNotice(null)
    startSaving(async () => {
      const result = await pickDiscoverCityAction(city.slug, how).catch(() => ({
        error: 'We couldn’t save that. Please try again.',
      }))
      if ('error' in result) {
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
      setOpen(false)
    })
  }

  async function useMyLocation() {
    const turn = ++asked.current
    setNotice(null)
    setLocating(true)
    const result = await locateCity(typeof navigator === 'undefined' ? undefined : navigator.geolocation, cities)
    if (turn !== asked.current) return
    setLocating(false)
    if (result.status === 'found') pick(result.city, 'location', result.point)
    else setNotice(result.status)
  }

  return (
    <>
      <Sheet open={open} onOpenChange={change}>
        <SheetTrigger asChild>
          <button
            type="button"
            className={cn('group inline-flex min-h-11 items-center gap-1.5 rounded-sm text-left font-subhead text-sm text-brand-black', focusRing)}
          >
            <MapPin className="size-[18px] shrink-0 text-amber" aria-hidden="true" />
            {current ? (
              <>
                <span className="sr-only">Your City: </span>
                <span className="font-semibold">{cityLabel(current)}</span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-amber underline underline-offset-[3px] group-hover:text-brand-black">
                  Change
                </span>
              </>
            ) : (
              <span className="font-semibold text-amber underline underline-offset-[3px] group-hover:text-brand-black">
                Pick Your City
              </span>
            )}
          </button>
        </SheetTrigger>
        <SheetContent
          side={isDesktop ? 'right' : 'bottom'}
          className={cn(
            'flex flex-col gap-0 bg-white p-0',
            isDesktop ? 'w-[420px] sm:max-w-[420px]' : 'max-h-[88dvh] rounded-t-2xl',
            // The sheet's own Close is a bare 16px X. Its only direct button (ticket 434).
            '[&>button]:right-2 [&>button]:top-2 [&>button]:flex [&>button]:size-11 [&>button]:items-center [&>button]:justify-center [&>button]:opacity-100'
          )}
        >
          <SheetHeader className="border-b border-charcoal/10 px-5 pt-5 pb-3 text-left">
            <SheetTitle className="font-headline text-xl text-brand-black">Pick Your City</SheetTitle>
            <SheetDescription className="pr-8 font-body text-sm text-charcoal">
              See places there first. Or use your location.
            </SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-4 pb-6">
            <button
              type="button"
              onClick={useMyLocation}
              disabled={saving}
              className={cn(
                'inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-brand-black bg-white px-5 font-subhead text-sm font-semibold text-brand-black transition-colors hover:bg-pale-lavender disabled:opacity-60',
                focusRing
              )}
            >
              <LocateFixed className="size-[18px]" aria-hidden="true" />
              {locating ? 'Finding Your City…' : 'Use My Location'}
            </button>

            {/* Always here, so a screen reader hears what lands in it. */}
            <div role="status">
              {notice && (
                <div className="mt-3 rounded-lg bg-pale-lavender px-4 py-3 font-body text-sm text-brand-black">
                  {notice === 'far' ? (
                    <>
                      <p className="font-subhead font-semibold">You’re Outside Our {cities.length} Cities</p>
                      <p className="mt-0.5">Pick one to explore, or see places that sell online.</p>
                      <Link
                        href={ONLINE_PLACES_HREF}
                        onClick={() => change(false)}
                        className={cn(
                          'mt-1 inline-flex min-h-11 items-center gap-1 rounded-sm font-subhead font-semibold text-amber underline underline-offset-[3px]',
                          focusRing
                        )}
                      >
                        See Online Places
                        <ArrowRight className="size-4" aria-hidden="true" />
                      </Link>
                    </>
                  ) : (
                    <p>{typeof notice === 'string' ? LOCATE_FAILURE_COPY[notice] : notice.message}</p>
                  )}
                </div>
              )}
            </div>

            <ul aria-label="Cities" className="m-0 mt-4 grid list-none grid-cols-2 gap-2 p-0">
              {cities.map((city) => {
                const on = city.slug === current?.slug
                return (
                  <li key={city.slug}>
                    <button
                      type="button"
                      aria-current={on ? 'true' : undefined}
                      disabled={saving}
                      onClick={() => pick(city, 'list', null)}
                      className={cn(
                        'flex min-h-11 w-full items-center justify-between gap-1 rounded-lg border px-3 py-2 text-left font-subhead text-sm text-brand-black transition-colors hover:border-brand-black disabled:opacity-60',
                        on ? 'border-brand-black font-semibold' : 'border-[#85838A]',
                        focusRing
                      )}
                    >
                      {cityLabel(city)}
                      {on && <Check className="size-4 shrink-0" aria-hidden="true" />}
                    </button>
                  </li>
                )
              })}
            </ul>
            <p className="mt-4 font-body text-sm text-charcoal">{keepsLine(member, homeName)}</p>
          </div>
        </SheetContent>
      </Sheet>
      <span role="status" className="sr-only">
        {said}
      </span>
    </>
  )
}
