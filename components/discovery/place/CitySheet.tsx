'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Check, ChevronDown, LocateFixed, MapPin } from 'lucide-react'

import { CITY_CHIP } from '@/components/discovery/place/PickCityFrame'
import { useSharedPoint } from '@/components/discovery/place/SharedPoint'
import { useCityPick } from '@/components/discovery/place/useCityPick'
import { useIsDesktop } from '@/components/discovery/useIsDesktop'
import { LOCATE_FAILURE_COPY } from '@/components/discovery/useLocate'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { cityLabel, ONLINE_PLACES_HREF, type DiscoverCity } from '@/lib/discover/place'
import { cn } from '@/lib/utils'

interface CitySheetProps {
  cities: DiscoverCity[]
  current: DiscoverCity | null
  member: 'visitor' | 'no_home' | 'has_home'
  homeName: string | null
  /** The More Cities chip in the Pick Your City box, instead of the place line's button. */
  more?: boolean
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
export function CitySheet({ cities, current: fromServer, member: memberAtLoad, homeName: homeAtLoad, more = false }: CitySheetProps) {
  const [open, setOpen] = useState(false)
  const { placeLineExpected } = useSharedPoint()
  const { locating, saving, notice, said, picked, newHome, reset, pick, locate } = useCityPick(cities, {
    replaced: more,
    onPicked: () => setOpen(false),
  })
  const current = picked ?? fromServer
  const member = newHome ? 'has_home' : memberAtLoad
  const homeName = newHome?.name ?? homeAtLoad
  const isDesktop = useIsDesktop()

  // Picked in the Pick Your City box, which this line has just replaced (ticket 445).
  const line = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!more && placeLineExpected()) line.current?.focus()
  }, [more, placeLineExpected])

  function change(next: boolean) {
    reset()
    setOpen(next)
  }

  return (
    <>
      <Sheet open={open} onOpenChange={change}>
        <SheetTrigger asChild>
          {more ? (
            <button type="button" className={cn(CITY_CHIP, 'gap-1.5')}>
              More Cities
              <ChevronDown className="size-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              ref={line}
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
          )}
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
              onClick={locate}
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
