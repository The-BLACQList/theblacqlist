import type { ReactNode } from 'react'

/**
 * Ticket 426 (Admin C): one item in a queue an admin decides on, when a table
 * row is too small for it. The order is fixed: what it is, the evidence, then
 * the decision, so a phone shows the evidence before the buttons (Q4).
 *
 * It is a list item: put it in a <ul>. `plain` is today's card, a white panel
 * of its own with the decision beside the evidence. `plain.row` is today's
 * other card, with the decision beside the title and the evidence under both.
 */
export function ReviewCard({
  title,
  pills,
  meta,
  actions,
  children,
  newLook = true,
  plain = {},
}: {
  /** What is being reviewed, already marked up by the page. */
  title?: ReactNode
  pills?: ReactNode
  /** Who, where and when. */
  meta?: ReactNode
  /** The decision. Always last in the new look. */
  actions?: ReactNode
  /** The evidence. */
  children?: ReactNode
  /** False draws today's order (admin passes the flag). */
  newLook?: boolean
  plain?: { card?: string; row?: string; lead?: string; pills?: string }
}) {
  const card = `${plain.card ?? 'flex flex-col gap-4 rounded-xl border border-charcoal/10 bg-white px-5 py-4 sm:flex-row sm:items-start sm:justify-between'} look-new:flex look-new:flex-col look-new:items-stretch look-new:gap-4 look-new:space-y-0 look-new:rounded-2xl look-new:border look-new:border-[#E7E6EB] look-new:bg-white look-new:p-5`
  const leadClass = `${plain.lead ?? 'min-w-0 flex-1'} look-new:min-w-0 look-new:break-words`
  const lead = (
    <>
      {(title || pills) && (
        <div className={`${plain.pills ?? 'flex flex-wrap items-center gap-2'} look-new:flex-wrap`}>
          {title}
          {pills}
        </div>
      )}
      {meta}
    </>
  )

  if (plain.row && !newLook) {
    return (
      <li data-kit="review-card" className={card}>
        <div className={plain.row}>
          <div className={leadClass}>{lead}</div>
          {actions}
        </div>
        {children}
      </li>
    )
  }
  return (
    <li
      data-kit="review-card"
      data-queue-row={newLook ? '' : undefined}
      className={`${card} look-new:focus-visible:outline-2 look-new:focus-visible:outline-offset-2 look-new:focus-visible:outline-ground`}
    >
      <div className={leadClass}>
        {lead}
        {!plain.row && children}
      </div>
      {plain.row && children}
      {actions}
    </li>
  )
}
