import type { ReactNode } from 'react'

/**
 * Ticket 417, build rule 39 (S15) and rule 33: when there is nothing, one card
 * with one Jost line, one sentence and at most two actions. Plain counts, never
 * reassurance ("No Claims Waiting", not "All Clear").
 *
 * The plain classes are today's admin empty card: centred, one 14px line in
 * Charcoal. Today's pages show only the sentence, so the title is drawn only in
 * the new look and stays readable to screen readers in both. The few that show
 * a title today pass `plainTitle` (ticket 426).
 */
export function EmptyState({
  title,
  body,
  actions,
  heading = 'h2',
  compact = false,
  plainTitle,
  plainBody = 'font-subhead text-sm text-charcoal-soft',
  plainBox = 'rounded-xl border border-charcoal/10 bg-white px-6 py-12 text-center',
}: {
  title: string
  body: ReactNode
  /** One Primary at most, and two actions in all (rule 39). */
  actions?: ReactNode
  heading?: 'h2' | 'h3'
  compact?: boolean
  /** The title in today's words, on the few pages that show one today. */
  plainTitle?: string
  /** Today's classes for the sentence, where a page differs. */
  plainBody?: string
  /** Today's box round it, where a page differs. */
  plainBox?: string
}) {
  const H = heading
  return (
    <div
      data-kit="empty-state"
      className={`${plainBox} look-new:flex look-new:flex-col look-new:items-start look-new:gap-2 look-new:rounded-2xl look-new:border look-new:border-[#E7E6EB] look-new:bg-white look-new:text-left ${
        compact ? 'look-new:p-6' : 'look-new:px-8 look-new:py-10'
      }`}
    >
      <H
        className={`${plainTitle ? 'mb-1 font-subhead text-sm font-semibold text-brand-black' : 'sr-only look-new:not-sr-only'} look-new:mb-0 look-new:font-headline look-new:text-[20px] look-new:font-medium look-new:leading-[1.25] look-new:tracking-normal look-new:text-ink`}
      >
        {plainTitle ? (
          <>
            <span className="look-new:hidden">{plainTitle}</span>
            <span className="hidden look-new:inline">{title}</span>
          </>
        ) : (
          title
        )}
      </H>
      <p
        className={`${plainBody} look-new:mt-0 look-new:max-w-[52ch] look-new:font-body look-new:text-base look-new:text-charcoal`}
      >
        {body}
      </p>
      {actions && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-3 look-new:mt-3 look-new:justify-start">
          {actions}
        </div>
      )}
    </div>
  )
}
