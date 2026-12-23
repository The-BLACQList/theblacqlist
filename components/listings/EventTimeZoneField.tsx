'use client'

import { useState, useSyncExternalStore } from 'react'
import { EVENT_ZONES, suggestedZone } from '@/lib/events/eventZone'

const noChange = () => () => {}
const browserZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone ?? null

/**
 * The Time Zone box on both event forms (ticket 454). It follows the State box
 * until the owner picks a zone themselves.
 */
export function EventTimeZoneField({
  id,
  state,
  saved = null,
  savedState = null,
  labelClassName,
  selectClassName,
}: {
  id: string
  /** What the State box says now. */
  state: string
  saved?: string | null
  savedState?: string | null
  labelClassName: string
  selectClassName: string
}) {
  const [picked, setPicked] = useState<string | null>(null)
  const browser = useSyncExternalStore(noChange, browserZone, () => null)
  const value = suggestedZone({ picked, saved, savedState, state, browser })
  const listed = EVENT_ZONES.some((z) => z.value === value)

  return (
    <>
      <label htmlFor={id} className={labelClassName}>
        Time Zone
      </label>
      <select
        id={id}
        name="timezone"
        value={value}
        onChange={(e) => setPicked(e.target.value)}
        className={selectClassName}
      >
        {!listed && <option value={value}>{value.replace(/_/g, ' ')}</option>}
        {EVENT_ZONES.map((z) => (
          <option key={z.value} value={z.value}>
            {z.label}
          </option>
        ))}
      </select>
    </>
  )
}
