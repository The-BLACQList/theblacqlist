import type { ReactNode } from 'react'

/**
 * Ticket 426 (Admin C): one item in a queue an admin decides on, when a table
 * row is too small for it. The order is fixed: what it is, the evidence, then
 * the decision, so a phone shows the evidence before the buttons (Q4).
 *
 * It is a list item: put it in a <ul>. `split` puts the evidence under the
 * title block as its own part, instead of inside it.
 */
export function ReviewCard({
  title,
  pills,
  meta,
  actions,
  children,
  split = false,
}: {
  /** What is being reviewed, already marked up by the page. */
  title?: ReactNode
  pills?: ReactNode
  /** Who, where and when. */
  meta?: ReactNode
  /** The decision. Always last. */
  actions?: ReactNode
  /** The evidence. */
  children?: ReactNode
  split?: boolean
}) {
  const card =
    'sm:justify-between flex flex-col items-stretch gap-4 space-y-0 rounded-2xl border border-[#E7E6EB] bg-white p-5'
  const leadClass = `flex-1 ${split ? 'space-y-1' : ''} min-w-0 break-words`
  const lead = (
    <>
      {(title || pills) && (
        <div className="flex items-center gap-2 flex-wrap">
          {title}
          {pills}
        </div>
      )}
      {meta}
    </>
  )
  return (
    <li
      data-kit="review-card"
      data-queue-row=""
      className={`${card} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ground`}
    >
      <div className={leadClass}>
        {lead}
        {!split && children}
      </div>
      {split && children}
      {actions}
    </li>
  )
}
