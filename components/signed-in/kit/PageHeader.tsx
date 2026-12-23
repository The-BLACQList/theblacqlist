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
      className={`inline-flex items-center font-subhead hover:text-charcoal -ml-1 mb-0 min-h-11 min-w-11 gap-1 text-sm font-semibold text-amber underline-offset-4 hover:underline ${FOCUS_RING}`}
    >
      <ChevronLeft className="size-4 shrink-0 block" aria-hidden="true" />
      <span>{back.label}</span>
    </Link>
  )
  return (
    <>
      {backRow && backLink}
      <header
        className="flex flex-row flex-wrap items-end justify-between gap-x-6 gap-y-4"
        data-kit="page-header"
      >
        <div className="min-w-0 flex-1 basis-[min(100%,420px)]">
          {!backRow && backLink}
          {eyebrow && (
            <p className="font-subhead font-semibold uppercase text-charcoal text-[13px] leading-[1.3] tracking-[0.08em]">
              {eyebrow}
            </p>
          )}
          <h1
            id={id}
            className="font-headline mt-2 text-[32px] font-medium leading-[1.1] tracking-[0.02em] text-ink [overflow-wrap:anywhere] md:text-[40px]"
          >
            {title}
          </h1>
          {sub && (
            <p className="mt-2 max-w-prose font-body text-base leading-normal text-charcoal">
              {sub}
            </p>
          )}
          {meta && <div className="flex items-center gap-2 mt-3 flex-wrap">{meta}</div>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
      </header>
    </>
  )
}
