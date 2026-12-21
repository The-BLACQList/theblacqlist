'use client'

import { useCallback, useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { LocateFixed, MapPin } from 'lucide-react'

import { FOCUS_RING, TARGET } from '@/components/account/refresh/look'
import { setPlanNearAction } from '@/lib/actions/account/dayPlan'
import type { PlanFrom } from '@/lib/account/dayPlanData'

/** "Stop Using My Location" on this tab: don't locate again on its own until they ask. */
const AREA_ONLY = 'bl_plan_area_only'

type LocateState = 'idle' | 'locating' | 'denied' | 'unavailable' | 'unsupported'

const FAILURE: Record<'denied' | 'unavailable' | 'unsupported', string> = {
  denied: 'Location is turned off for this site. You can turn it on in your browser settings.',
  unavailable: 'We couldn’t get your location just now. Try again in a moment.',
  unsupported: 'This browser can’t share a location.',
}

const HELP: Record<PlanFrom, string> = {
  here: 'Places near you, and your first stop from here. Rounded to about half a mile, never saved.',
  area: 'Places near your area.',
  none: 'Use your location, or set your area on My Account.',
}

const link = `${TARGET} font-subhead text-sm font-semibold text-ink underline underline-offset-4 disabled:opacity-70 ${FOCUS_RING}`

/**
 * Starting From (founder 12-20: "make sure it's taking the user's current
 * location into account"). Where the day is planned from: the member's
 * location when their browser shares it, else their area. The browser only
 * asks when they tap Use My Location; when they already allowed it for this
 * site, it's used straight away, the same as Distance From You on a listing.
 */
export function StartFrom({ from, onAnnounce }: { from: PlanFrom; onAnnounce: (said: string) => void }) {
  const router = useRouter()
  const [state, setState] = useState<LocateState>('idle')
  const [pending, startTransition] = useTransition()

  const locate = useCallback(
    (asked: boolean) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        if (asked) setState('unsupported')
        return
      }
      if (asked) {
        try {
          sessionStorage.removeItem(AREA_ONLY)
        } catch {
          // Storage blocked: nothing to undo.
        }
      }
      setState('locating')
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          startTransition(async () => {
            const result = await setPlanNearAction({ lat: pos.coords.latitude, lng: pos.coords.longitude })
            if ('error' in result) {
              setState(asked ? 'unavailable' : 'idle')
              return
            }
            setState('idle')
            onAnnounce('Planning from your location.')
            router.refresh()
          }),
        // Quietly on arrival: a failure there just leaves the area in place.
        (err) => setState(!asked ? 'idle' : err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable'),
        { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 }
      )
    },
    [router, onAnnounce]
  )

  // Already allowed for this site: no prompt will show, so plan from where they are.
  useEffect(() => {
    if (from === 'here') return
    try {
      if (sessionStorage.getItem(AREA_ONLY) === '1') return
    } catch {
      // Storage blocked: carry on.
    }
    let cancelled = false
    navigator.permissions
      ?.query({ name: 'geolocation' })
      .then((status) => {
        if (!cancelled && status.state === 'granted') locate(false)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [from, locate])

  function stopUsing() {
    try {
      sessionStorage.setItem(AREA_ONLY, '1')
    } catch {
      // Storage blocked: the cookie still goes.
    }
    startTransition(async () => {
      const result = await setPlanNearAction(null)
      if ('error' in result) return
      onAnnounce('Planning from your area.')
      router.refresh()
    })
  }

  const busy = state === 'locating' || pending
  const failure = state === 'denied' || state === 'unavailable' || state === 'unsupported' ? FAILURE[state] : null

  return (
    <div className="grid gap-1" data-testid="plan-start" data-from={from}>
      <p className="mb-1 font-subhead text-base font-semibold text-ink">Starting From</p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <p className="flex items-center gap-2 font-subhead text-[15px] text-ink" data-testid="plan-start-label">
          {from === 'here' ? <LocateFixed className="size-4" aria-hidden="true" /> : <MapPin className="size-4" aria-hidden="true" />}
          {from === 'here' ? 'Your Location' : from === 'area' ? 'Your Area' : 'Not Set'}
        </p>
        {from === 'here' ? (
          <button type="button" onClick={stopUsing} disabled={busy} className={link} data-testid="plan-start-area">
            Stop Using My Location
          </button>
        ) : (
          <button type="button" onClick={() => locate(true)} disabled={busy} className={link} data-testid="plan-start-here">
            {busy ? 'Finding You' : 'Use My Location'}
          </button>
        )}
      </div>
      <p className="font-subhead text-sm text-charcoal">{HELP[from]}</p>
      {failure && (
        <p role="status" className="font-subhead text-sm text-ink" data-testid="plan-start-failure">
          {failure}
        </p>
      )}
    </div>
  )
}
