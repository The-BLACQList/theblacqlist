import type { ReactNode } from 'react'

/**
 * Ticket 432: one fact on a waiting card. "Product: Shea Butter" on a line
 * today; in the new look the label sits over its value.
 */
export function Fact({
  label,
  children,
  wrap = '',
}: {
  label: string
  children: ReactNode
  /** Today's extra classes for a long value. */
  wrap?: string
}) {
  return (
    <div className="look-new:min-w-0">
      <dt className="inline text-charcoal-soft look-new:block look-new:font-subhead look-new:text-sm look-new:text-charcoal">
        {label}
        <span className="look-new:hidden">: </span>
      </dt>
      <dd
        className={`inline text-charcoal ${wrap} look-new:block look-new:text-base look-new:text-ink look-new:[overflow-wrap:anywhere]`}
      >
        {children}
      </dd>
    </div>
  )
}

/** The grid the facts sit in. */
export const FACTS =
  'grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2 font-body text-sm look-new:gap-y-3'
