'use client'

import { useState, useTransition } from 'react'
import { MapPin } from 'lucide-react'

import { CityCombobox } from '@/components/onboarding/CityCombobox'
import { setHomePlaceAction } from '@/lib/actions/account/setHomePlace'
import type { PlaceSuggestion } from '@/lib/geo/placeQueries'

/**
 * Ticket 380: the one-tap City card on My Account, for a member with no home
 * place. Pick a town (or Use My Location) and Save: My Account and
 * Recommended then lead with what is near them. The server renders it only
 * while FEATURE_ACCOUNT_HOME is on and no place is saved.
 */
export function CityAskCard({ className = '' }: { className?: string }) {
  const [place, setPlace] = useState<PlaceSuggestion | null>(null)
  const [result, setResult] = useState<{ cityName: string | null; placeLabel: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function save() {
    if (!place) {
      setError('Pick your city from the list.')
      return
    }
    setError(null)
    startTransition(async () => {
      const r = await setHomePlaceAction(place.geoid)
      if ('error' in r) setError(r.error)
      else setResult({ cityName: r.cityName, placeLabel: r.placeLabel })
    })
  }

  return (
    <section
      aria-labelledby="city-ask-heading"
      className={`rounded-2xl border border-charcoal/10 bg-white p-5 ${className}`}
    >
      <div className="flex items-start gap-3">
        <MapPin className="mt-0.5 size-5 shrink-0 text-amber-700" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h2 id="city-ask-heading" className="font-headline text-lg text-brand-black">
            Where Do You Call Home?
          </h2>
          {result ? (
            <p role="status" className="mt-1 font-body text-sm text-charcoal">
              {result.cityName
                ? `Saved. We'll show you what's on near ${result.cityName}.`
                : `Saved ${result.placeLabel}. The BLACQList isn't near you yet, so we'll show the best from everywhere.`}
            </p>
          ) : (
            <>
              <p id="city-ask-hint" className="mt-1 font-body text-sm text-charcoal">
                Tell us your city and this page shows what&apos;s on near you each week.
              </p>
              <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-start">
                <div className="relative min-w-0 flex-1">
                  <label htmlFor="account-city" className="sr-only">
                    Your City
                  </label>
                  <CityCombobox
                    id="account-city"
                    value={place}
                    onChange={(p) => {
                      setPlace(p)
                      setError(null)
                    }}
                    describedBy="city-ask-hint"
                    className="h-11 w-full rounded-lg border border-charcoal/30 bg-white font-subhead text-sm text-brand-black px-3 pr-9 focus:outline-none focus:ring-2 focus:ring-brand-black/20 focus:border-brand-black"
                  />
                </div>
                <button
                  type="button"
                  onClick={save}
                  disabled={pending}
                  className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-full bg-brand-black px-5 font-subhead text-sm font-semibold text-gold hover:bg-charcoal disabled:opacity-60"
                >
                  Save My City
                </button>
              </div>
              {error && (
                <p role="alert" className="mt-2 font-body text-xs text-red-700">
                  {error}
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  )
}
