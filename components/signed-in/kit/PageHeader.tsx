import Link from 'next/link'
import type { ReactNode } from 'react'
import { ChevronLeft } from 'lucide-react'

import { FOCUS_RING, TARGET } from '@/components/account/refresh/look'

/**
 * Ticket 417: the page header (M1 Quiet Header, Admin C). The plain classes are
 * today's admin header (an h1 at text-2xl, a 14px line under it), so a page
 * can move onto it with no change while FEATURE_SIGNED_IN_REFRESH is off. The
 * look-new: classes are the canon: an Inter 600 13px eyebrow, a Jost 500 h1 at
 * 32/40, a body-size line in Charcoal, and the page's one Primary on the right.
 */
export function PageHeader({
  title,
  eyebrow,
  sub,
  actions,
  back,
  id,
}: {
  title: string
  eyebrow?: string
  /** One sentence. Body size in the new look (rule 5). */
  sub?: ReactNode
  /** At most one Primary (rule 11). */
  actions?: ReactNode
  /** "Back to Claims": the words start the name (rule 19). */
  back?: { href: string; label: string }
  id?: string
}) {
  return (
    <header
      className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 look-new:gap-y-4"
      data-kit="page-header"
    >
      <div className="min-w-0 flex-1 basis-[min(100%,420px)]">
        {back && (
          <Link
            href={back.href}
            className={`${TARGET} -ml-1 gap-1 font-subhead text-sm font-semibold text-amber underline-offset-4 hover:underline ${FOCUS_RING}`}
          >
            <ChevronLeft className="size-4 shrink-0" aria-hidden="true" />
            {back.label}
          </Link>
        )}
        {eyebrow && (
          <p className="font-subhead text-xs font-semibold uppercase tracking-[0.14em] text-charcoal look-new:text-[13px] look-new:leading-[1.3] look-new:tracking-[0.08em]">
            {eyebrow}
          </p>
        )}
        <h1
          id={id}
          className="font-headline text-2xl text-brand-black look-new:mt-2 look-new:text-[32px] look-new:font-medium look-new:leading-[1.1] look-new:tracking-[0.02em] look-new:text-ink look-new:md:text-[40px]"
        >
          {title}
        </h1>
        {sub && (
          <p className="mt-0.5 font-subhead text-sm text-charcoal-soft look-new:mt-2 look-new:max-w-prose look-new:font-body look-new:text-base look-new:leading-normal look-new:text-charcoal">
            {sub}
          </p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
    </header>
  )
}
