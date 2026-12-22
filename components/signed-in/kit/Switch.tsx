'use client'

import { useState } from 'react'

import { FOCUS_RING } from '@/components/account/refresh/look'

/**
 * Ticket 417, build rule 28 (T18): a toggle is a real button with
 * role="switch" and aria-checked, and the whole row is the target. Its name is
 * the visible label. The off state has a 3:1 Edge border. With `name`, a
 * hidden input carries "on" or "off" in the form.
 */
export function Switch({
  id,
  label,
  sub,
  checked,
  defaultChecked = false,
  onCheckedChange,
  name,
  disabled = false,
  testId,
}: {
  id: string
  label: string
  sub?: string
  checked?: boolean
  defaultChecked?: boolean
  onCheckedChange?: (on: boolean) => void
  name?: string
  disabled?: boolean
  /** A data-testid for e2e specs that already find a page's switch by it. */
  testId?: string
}) {
  const [own, setOwn] = useState(defaultChecked)
  const on = checked ?? own
  const subId = sub ? `${id}-sub` : undefined
  return (
    <>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={on}
        aria-describedby={subId}
        disabled={disabled}
        data-kit="switch"
        data-testid={testId}
        onClick={() => {
          const next = !on
          if (checked === undefined) setOwn(next)
          onCheckedChange?.(next)
        }}
        className={`flex min-h-12 w-full items-center gap-3 rounded-xl py-1 text-left disabled:opacity-60 ${FOCUS_RING}`}
      >
        <span
          aria-hidden="true"
          className={`relative h-[26px] w-11 shrink-0 rounded-full border transition-colors ${
            on ? 'border-ink bg-ink' : 'border-[#85838A] bg-white'
          }`}
        >
          <span
            className={`absolute top-[2px] size-5 rounded-full transition-[left] ${on ? 'left-[20px] bg-white' : 'left-[2px] bg-charcoal'}`}
          />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="font-subhead text-base font-semibold text-ink">{label}</span>
          {sub && (
            <span id={subId} className="font-subhead text-sm text-charcoal">
              {sub}
            </span>
          )}
        </span>
      </button>
      {name && <input type="hidden" name={name} value={on ? 'on' : 'off'} />}
    </>
  )
}
