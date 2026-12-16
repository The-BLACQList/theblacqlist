'use client'

import Link from 'next/link'
import { useState, useSyncExternalStore, useTransition } from 'react'
import { Mail } from 'lucide-react'

import { updateNotificationPrefAction } from '@/lib/actions/account/updateNotificationPrefs'
import { browserTimezone } from '@/app/account/notifications/NotificationSwitches'

/** localStorage: "Not Now" hides the card on this device for 30 days. */
export const WEEKLY_EDIT_CARD_KEY = 'bq-weekly-edit-card-hidden-until'
const HIDE_DAYS = 30
const HIDDEN_EVENT = 'bq-weekly-edit-card-hidden'

const subscribe = (notify: () => void) => {
  window.addEventListener(HIDDEN_EVENT, notify)
  return () => window.removeEventListener(HIDDEN_EVENT, notify)
}

function hiddenOnThisDevice(): boolean {
  try {
    return Number(window.localStorage.getItem(WEEKLY_EDIT_CARD_KEY) ?? 0) > Date.now()
  } catch {
    // Private mode: the card just shows.
    return false
  }
}

/**
 * Ticket 361: the calm opt-in for the Weekly Edit, on the account home and the
 * empty Saved page (founder, 2026-12-15: Settings plus calm prompts, nothing
 * at sign-up). One tap turns it on with the browser's time zone. The server
 * only renders it while the habits flag is on and the Edit is off.
 */
export function WeeklyEditCard({ className = '' }: { className?: string }) {
  const [state, setState] = useState<'offer' | 'hidden' | 'on' | 'error'>('offer')
  const [pending, startTransition] = useTransition()
  // Shown on the server, so most members see no shift; a "Not Now" on this
  // device hides it once the page hydrates.
  const hiddenHere = useSyncExternalStore(subscribe, hiddenOnThisDevice, () => false)

  if (state === 'hidden' || (hiddenHere && state === 'offer')) return null

  function turnOn() {
    startTransition(async () => {
      const result = await updateNotificationPrefAction('weekly_edit', true, browserTimezone())
      setState('error' in result ? 'error' : 'on')
    })
  }

  function notNow() {
    try {
      window.localStorage.setItem(WEEKLY_EDIT_CARD_KEY, String(Date.now() + HIDE_DAYS * 24 * 60 * 60 * 1000))
    } catch {
      // Nothing to remember it in; hide it for this visit.
    }
    window.dispatchEvent(new Event(HIDDEN_EVENT))
    setState('hidden')
  }

  return (
    <section
      aria-labelledby="weekly-edit-card-heading"
      className={`rounded-2xl border border-charcoal/10 bg-white p-5 ${className}`}
    >
      <div className="flex items-start gap-3">
        <Mail className="mt-0.5 size-5 shrink-0 text-amber-700" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h2 id="weekly-edit-card-heading" className="font-headline text-lg text-brand-black">
            Get the Weekly Edit
          </h2>
          {state === 'on' ? (
            <p role="status" className="mt-1 font-body text-sm text-charcoal">
              You&apos;re in. It comes Thursday morning.{' '}
              <Link href="/account/notifications" className="font-semibold underline underline-offset-2">
                Choose Other Emails
              </Link>
            </p>
          ) : (
            <>
              <p className="mt-1 font-body text-sm text-charcoal">
                One email on Thursday morning with what is on near you and new from places you saved. Off any time.
              </p>
              {state === 'error' && (
                <p role="alert" className="mt-2 font-body text-xs text-red-700">
                  We couldn&apos;t save that. Please try again.
                </p>
              )}
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={turnOn}
                  disabled={pending}
                  className="inline-flex min-h-11 items-center rounded-full bg-brand-black px-5 font-subhead text-sm font-semibold text-gold hover:bg-charcoal disabled:opacity-60"
                >
                  Turn It On
                </button>
                <button
                  type="button"
                  onClick={notNow}
                  className="inline-flex min-h-11 items-center px-2 font-subhead text-sm font-semibold text-charcoal underline underline-offset-2"
                >
                  Not Now
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  )
}
