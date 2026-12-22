import Link from 'next/link'
import type { ReactNode } from 'react'
import { ChevronLeft } from 'lucide-react'

import { FOCUS_RING } from '@/components/account/refresh/look'

/**
 * Ticket 417: the page header (M1 Quiet Header, Admin C). An Inter 600 13px eyebrow, a Jost 500 h1 at
 * 32/40, a body-size line in Charcoal, and the page's one Primary on the right.
 * `meta` is the row of badges under a detail page's title.
 */
export function PageHeader({
  title,
  eyebrow,
  sub,
  actions,
  back,
  meta,
  id,
  backRow = false,
}: {
  title: string
  eyebrow?: string
  /** One sentence, at body size (rule 5). */
  sub?: ReactNode
  /** At most one Primary (rule 11). */
  actions?: ReactNode
  /** "Back to Claims": the words start the name (rule 19). */
  back?: { href: string; label: string }
  /** Pills under the title (detail pages). */
  meta?: ReactNode
  id?: string
  /** The back link is a row of its own above the header, spaced by the page. */
  backRow?: boolean
}) {
  const backLink = back && (
    <Link
      href={back.href}
      className={`inline-flex items-center gap-1 font-subhead text-xs text-charcoal-soft hover:text-charcoal look-new:-ml-1 look-new:mb-0 look-new:min-h-11 look-new:min-w-11 look-new:gap-1 look-new:text-sm look-new:font-semibold look-new:text-amber look-new:underline-offset-4 look-new:hover:underline ${FOCUS_RING}`}
    >
      <ChevronLeft className="hidden size-4 shrink-0 look-new:block" aria-hidden="true" />
      <span>{back.label}</span>
    </Link>
  )
  return (
    <>
      {backRow && backLink}
      <header
        className={`flex items-start justify-between gap-4 look-new:flex look-new:flex-row look-new:flex-wrap look-new:items-end look-new:justify-between look-new:gap-x-6 look-new:gap-y-4`}
        data-kit="page-header"
      >
        <div className="min-w-0 look-new:flex-1 look-new:basis-[min(100%,420px)]">
          {!backRow && backLink}
          {eyebrow && (
            <p className="font-subhead text-xs font-semibold uppercase tracking-[0.14em] text-charcoal look-new:text-[13px] look-new:leading-[1.3] look-new:tracking-[0.08em]">
              {eyebrow}
            </p>
          )}
          <h1
            id={id}
            className={`font-headline text-2xl text-brand-black look-new:mt-2 look-new:text-[32px] look-new:font-medium look-new:leading-[1.1] look-new:tracking-[0.02em] look-new:text-ink look-new:[overflow-wrap:anywhere] look-new:md:text-[40px]`}
          >
            {title}
          </h1>
          {sub && (
            <p
              className={`mt-0.5 font-subhead text-sm text-charcoal-soft look-new:mt-2 look-new:max-w-prose look-new:font-body look-new:text-base look-new:leading-normal look-new:text-charcoal`}
            >
              {sub}
            </p>
          )}
          {meta && (
            <div
              className={`mt-1 flex items-center gap-2 look-new:mt-3 look-new:flex-wrap`}
            >
              {meta}
            </div>
          )}
        </div>
        {actions && (
          <div className="look-new:flex look-new:flex-wrap look-new:items-center look-new:gap-3">
            {actions}
          </div>
        )}
      </header>
    </>
  )
}
