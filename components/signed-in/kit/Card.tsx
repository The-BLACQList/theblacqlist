import type { ReactNode } from 'react'

/**
 * Ticket 417: the card. One card family (rule 10): white, 16px corners, a
 * #E7E6EB line, on the #F4F4F7 ground. A titled card is a
 * section named by its h2, set as the in-card section title (Jost 500 20, U07).
 */
export function Card({
  title,
  titleId,
  sub,
  action,
  children,
  pad = true,
  as = 'section',
  className = '',
}: {
  title?: string
  /** Needed with a title, so the section is named by it. */
  titleId?: string
  sub?: ReactNode
  action?: ReactNode
  children?: ReactNode
  pad?: boolean
  as?: 'section' | 'div' | 'article'
  className?: string
}) {
  const Tag = as
  const named = title && titleId && as !== 'div' ? { 'aria-labelledby': titleId } : {}
  return (
    <Tag
      {...named}
      data-kit="card"
      className={`rounded-2xl border border-[#E7E6EB] bg-white ${pad ? 'p-5 md:p-6' : 'overflow-hidden'} ${className}`.trim()}
    >
      {title && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="font-headline text-[20px] font-medium leading-[1.25] tracking-normal text-ink"
            >
              {title}
            </h2>
            {sub && <p className="font-subhead mt-1 text-base text-charcoal">{sub}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </Tag>
  )
}
