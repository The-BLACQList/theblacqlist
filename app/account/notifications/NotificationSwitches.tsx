'use client'

import { useState, useTransition } from 'react'
import { AlertCircle, Bell } from 'lucide-react'

import { updateNotificationPrefAction } from '@/lib/actions/account/updateNotificationPrefs'
import { PREF_COPY, type NotifyPref } from '@/lib/notify/kinds'

interface Props {
  prefs: NotifyPref[]
  initial: Record<NotifyPref, boolean>
}

export function browserTimezone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone
  } catch {
    return undefined
  }
}

/**
 * The habit email switches (ticket 361). Each saves as soon as it is flipped,
 * with the browser's time zone, and flips back with a message if the save
 * fails. Every switch starts off: nothing is sent until a member turns it on.
 */
export function NotificationSwitches({ prefs, initial }: Props) {
  const [on, setOn] = useState(initial)
  const [message, setMessage] = useState<{ kind: 'saved' | 'error'; text: string } | null>(null)
  const [pending, startTransition] = useTransition()

  function onChange(pref: NotifyPref, next: boolean) {
    setOn((s) => ({ ...s, [pref]: next }))
    setMessage(null)
    startTransition(async () => {
      const result = await updateNotificationPrefAction(pref, next, browserTimezone())
      if ('error' in result) {
        setOn((s) => ({ ...s, [pref]: !next }))
        setMessage({ kind: 'error', text: result.error })
      } else {
        setMessage({ kind: 'saved', text: 'Saved.' })
      }
    })
  }

  return (
    <section aria-labelledby="habit-emails-heading" className="bg-white rounded-2xl border border-charcoal/10 p-6">
      <div className="flex items-center gap-2 mb-1">
        <Bell className="size-4 text-amber-700" aria-hidden="true" />
        <h2 id="habit-emails-heading" className="font-headline text-lg text-brand-black">
          Emails You Choose
        </h2>
      </div>
      <p className="mb-5 font-body text-xs text-charcoal-soft">
        Each one is off until you turn it on. Alerts are capped at 2 a week, and every email has a one-click
        unsubscribe link.
      </p>

      <ul className="space-y-4">
        {prefs.map((pref) => {
          const id = `notify-${pref}`
          return (
            <li key={pref} className="flex items-start gap-3">
              <input
                id={id}
                type="checkbox"
                role="switch"
                checked={on[pref]}
                disabled={pending}
                onChange={(e) => onChange(pref, e.target.checked)}
                aria-describedby={`${id}-hint`}
                className="mt-0.5 size-5 shrink-0 accent-amber-gold disabled:opacity-60"
              />
              <div className="min-w-0">
                <label htmlFor={id} className="font-subhead text-sm font-semibold text-brand-black">
                  {PREF_COPY[pref].label}
                </label>
                <p id={`${id}-hint`} className="mt-0.5 font-body text-xs text-charcoal-soft">
                  {PREF_COPY[pref].hint}
                </p>
              </div>
            </li>
          )
        })}
      </ul>

      <div aria-live="polite" className="min-h-5 mt-3">
        {message?.kind === 'saved' && <p className="font-body text-xs text-charcoal-soft">{message.text}</p>}
        {message?.kind === 'error' && (
          <p role="alert" className="flex items-center gap-1.5 font-body text-xs text-red-700">
            <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
            {message.text}
          </p>
        )}
      </div>
    </section>
  )
}
