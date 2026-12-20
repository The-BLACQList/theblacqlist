'use client'

import { useState, useTransition } from 'react'
import { AlertCircle, Lock } from 'lucide-react'

import { updateShowProgressAction } from '@/lib/actions/account/updateShowProgress'

/**
 * Settings, Privacy (ticket 413, G1): the Progress and Stamps switch.
 * Creative D4: a real, focusable switch named for what it shows, on by
 * default, its state announced (aria-checked) and written beside it. Never
 * "Hide … Off". The whole row is the target, at least 44px tall. Saves as soon
 * as it is flipped, and flips back with a message if the save fails.
 */
export function PrivacySection({ initialOn }: { initialOn: boolean }) {
  const [on, setOn] = useState(initialOn)
  const [message, setMessage] = useState<{ kind: 'saved' | 'error'; text: string } | null>(null)
  const [pending, startTransition] = useTransition()

  function flip() {
    const next = !on
    setOn(next)
    setMessage(null)
    startTransition(async () => {
      const result = await updateShowProgressAction(next)
      if ('error' in result) {
        setOn(!next)
        setMessage({ kind: 'error', text: result.error })
      } else {
        setMessage({ kind: 'saved', text: 'Saved.' })
      }
    })
  }

  return (
    <section aria-labelledby="privacy-heading" className="mt-8 rounded-2xl border border-charcoal/10 bg-white p-6" data-testid="settings-privacy">
      <div className="mb-4 flex items-center gap-2">
        <Lock className="size-4 text-ground" aria-hidden="true" />
        <h2 id="privacy-heading" className="font-headline text-lg text-ground">
          Privacy
        </h2>
      </div>

      <button
        type="button"
        role="switch"
        id="progress-and-stamps"
        aria-checked={on}
        aria-describedby="progress-and-stamps-hint"
        disabled={pending}
        onClick={flip}
        data-testid="progress-switch"
        className="flex min-h-11 w-full items-center justify-between gap-4 rounded-xl text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ground disabled:opacity-70"
      >
        <span className="min-w-0">
          <span className="block font-subhead text-[15px] font-semibold text-ground">Progress and Stamps</span>
          <span id="progress-and-stamps-hint" className="mt-0.5 block font-body text-sm text-charcoal">
            Your month of picks on My Account, and the Been There stamps. Only you see them.
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <span className="font-subhead text-sm font-semibold text-ground" aria-hidden="true">
            {on ? 'On' : 'Off'}
          </span>
          <span
            aria-hidden="true"
            className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors ${on ? 'bg-ground' : 'bg-[#76757D]'}`}
          >
            <span className={`inline-block size-5 rounded-full bg-white transition-transform ${on ? 'translate-x-6' : 'translate-x-1'}`} />
          </span>
        </span>
      </button>

      <div aria-live="polite" className="mt-3 min-h-5">
        {message?.kind === 'saved' && <p className="font-body text-sm text-charcoal">{message.text}</p>}
        {message?.kind === 'error' && (
          <p role="alert" className="flex items-center gap-1.5 font-body text-sm text-ground">
            <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
            {message.text}
          </p>
        )}
      </div>
    </section>
  )
}
