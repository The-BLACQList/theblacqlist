import type { ReactNode } from 'react'

/**
 * Ticket 417: the card. Today's plain card is a 12px white panel with a faint
 * charcoal line. The new look is one card family (rule 10): 16px for features
 * and page cards, a #E7E6EB line, on the #F4F4F7 ground. A titled card is a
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
      className={`rounded-xl border border-charcoal/10 bg-white look-new:rounded-2xl look-new:border-[#E7E6EB] ${pad ? 'p-5 md:p-6' : 'overflow-hidden'} ${className}`.trim()}
    >
      {title && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="font-headline text-lg text-brand-black look-new:text-[20px] look-new:font-medium look-new:leading-[1.25] look-new:tracking-normal look-new:text-ink"
            >
              {title}
            </h2>
            {sub && (
              <p className="mt-0.5 font-subhead text-sm text-charcoal-soft look-new:mt-1 look-new:text-base look-new:text-charcoal">
                {sub}
              </p>
            )}
          </div>
          {action}
        </div>
      )}
      {children}
    </Tag>
  )
}
