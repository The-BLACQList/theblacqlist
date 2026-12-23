import type { ReactNode } from 'react'

/**
 * Ticket 432: one fact on a waiting card, the label over its value.
 */
export function Fact({
  label,
  children,
  wrap = '',
}: {
  label: string
  children: ReactNode
  /** Extra classes for a long value. */
  wrap?: string
}) {
  return (
    <div className="min-w-0">
      <dt className="block font-subhead text-sm text-charcoal">
        {label}
      </dt>
      <dd
        className={`${wrap} block text-base text-ink [overflow-wrap:anywhere]`}
      >
        {children}
      </dd>
    </div>
  )
}

/** The grid the facts sit in. */
export const FACTS =
  'grid grid-cols-1 gap-x-6 sm:grid-cols-2 font-body text-sm gap-y-3'
