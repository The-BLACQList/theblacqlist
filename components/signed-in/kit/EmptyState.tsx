import type { ReactNode } from 'react'

/**
 * Ticket 417, build rule 39 (S15) and rule 33: when there is nothing, one card
 * with one Jost line, one sentence and at most two actions. Plain counts, never
 * reassurance ("No Claims Waiting", not "All Clear").
 */
export function EmptyState({
  title,
  body,
  actions,
  heading = 'h2',
  compact = false,
}: {
  title: string
  body: ReactNode
  /** One Primary at most, and two actions in all (rule 39). */
  actions?: ReactNode
  heading?: 'h2' | 'h3'
  compact?: boolean
}) {
  const H = heading
  return (
    <div
      data-kit="empty-state"
      className={`flex flex-col items-start gap-2 rounded-2xl border border-[#E7E6EB] bg-white text-left ${
        compact ? 'p-6' : 'px-8 py-10'
      }`}
    >
      <H className="mb-0 font-headline text-[20px] font-medium leading-[1.25] tracking-normal text-ink">
        {title}
      </H>
      <p className="mt-0 max-w-[52ch] font-body text-base text-charcoal">{body}</p>
      {actions && (
        <div className="flex flex-wrap items-center gap-3 mt-3 justify-start">{actions}</div>
      )}
    </div>
  )
}
