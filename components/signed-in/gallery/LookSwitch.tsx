'use client'

import { useState, type ReactNode } from 'react'

import { FOCUS_RING } from '@/components/account/refresh/look'

/**
 * Ticket 417: the gallery's "New Look / Today" switch. It only sets
 * data-look="new" on the wrapper, which is all a page will do once 418 sets it
 * on the frame, so both looks are the same components side by side in time.
 */
export function LookSwitch({ children }: { children: ReactNode }) {
  const [look, setLook] = useState<'new' | 'today'>('new')
  const chip = (on: boolean) =>
    `inline-flex min-h-11 items-center rounded-full border px-4 font-subhead text-base ${
      on ? 'border-ink bg-ink font-semibold text-white' : 'border-[#85838A] bg-white font-medium text-ink'
    } ${FOCUS_RING}`
  return (
    <div className="grid gap-5">
      <div role="group" aria-label="Look" className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={look === 'new'} onClick={() => setLook('new')} className={chip(look === 'new')}>
          New Look
        </button>
        <button type="button" aria-pressed={look === 'today'} onClick={() => setLook('today')} className={chip(look === 'today')}>
          Today
        </button>
      </div>
      <div
        data-look={look === 'new' ? 'new' : undefined}
        data-testid="kit-look"
        className="grid min-w-0 gap-8 rounded-2xl p-0 look-new:bg-[#F4F4F7] look-new:p-4 md:look-new:p-6"
      >
        {children}
      </div>
    </div>
  )
}
