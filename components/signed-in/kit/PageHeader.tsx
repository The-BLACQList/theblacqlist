import Link from 'next/link'
import type { ReactNode } from 'react'
import { ArrowLeft, ChevronLeft } from 'lucide-react'

import { FOCUS_RING } from '@/components/account/refresh/look'

/** Today's three back links in admin, by the space each leaves under it. */
const PLAIN_BACK = {
  /** An arrow icon over a new or edit form. */
  arrow:
    'inline-flex items-center gap-1.5 font-subhead text-xs font-semibold text-charcoal-soft hover:text-amber mb-4',
  /** "← Back to Claims", a row of its own over a detail page. */
  row: 'inline-flex items-center gap-1 font-subhead text-xs text-charcoal-soft hover:text-charcoal',
  /** "Back to Receipts", no arrow, 44px tall. */
  plain:
    'inline-flex items-center min-h-11 mb-3 font-subhead text-sm text-charcoal-soft hover:text-brand-black',
  /** "← Reports & Corrections", tight over the title. */
  tight: 'font-subhead text-xs font-semibold text-charcoal-soft hover:text-amber',
  /** A 12px arrow and the parent's name, over Search Analytics. */
  small:
    'inline-flex items-center gap-1 font-body text-xs text-charcoal-soft hover:text-brand-black transition-colors mb-3',
  /** "← Back to Verification Queue", a line over the title. */
  over: 'mb-2 inline-block font-subhead text-xs text-charcoal-soft hover:text-brand-black',
  /** "← Marketplace", over Product Review (432). */
  soft: 'font-subhead text-xs text-charcoal-soft hover:text-brand-black',
  /** "← Marketplace" in amber, over Shop Orders and Cases (432). */
  amber: 'font-subhead text-sm font-semibold text-amber',
} as const

/**
 * Ticket 417: the page header (M1 Quiet Header, Admin C). The plain classes are
 * today's admin header (an h1 at text-2xl, a 14px line under it), so a page
 * can move onto it with no change while FEATURE_SIGNED_IN_REFRESH is off. The
 * look-new: classes are the canon: an Inter 600 13px eyebrow, a Jost 500 h1 at
 * 32/40, a body-size line in Charcoal, and the page's one Primary on the right.
 *
 * Ticket 426: `plain` carries today's classes where an admin page differs, and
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
  plain = {},
}: {
  title: string
  eyebrow?: string
  /** One sentence. Body size in the new look (rule 5). */
  sub?: ReactNode
  /** At most one Primary (rule 11). */
  actions?: ReactNode
  /** "Back to Claims": the words start the name (rule 19). */
  back?: { href: string; label: string }
  /** Pills under the title (detail pages). */
  meta?: ReactNode
  id?: string
  plain?: {
    back?: keyof typeof PLAIN_BACK
    /** Added to the back link, for a hover color the kit doesn't carry. */
    backHover?: string
    wrap?: string
    title?: string
    sub?: string
    meta?: string
  }
}) {
  const backLink = back && (
    <Link
      href={back.href}
      className={`${PLAIN_BACK[plain.back ?? 'row']} ${plain.backHover ?? ''} look-new:-ml-1 look-new:mb-0 look-new:min-h-11 look-new:min-w-11 look-new:gap-1 look-new:text-sm look-new:font-semibold look-new:text-amber look-new:underline-offset-4 look-new:hover:underline ${['tight', 'over', 'soft', 'amber'].includes(plain.back ?? 'row') ? 'look-new:inline-flex look-new:items-center' : ''} ${FOCUS_RING}`}
    >
      <ChevronLeft className="hidden size-4 shrink-0 look-new:block" aria-hidden="true" />
      {(plain.back === 'arrow' || plain.back === 'small') && (
        <ArrowLeft
          className={`${plain.back === 'small' ? 'size-3' : 'size-3.5'} look-new:hidden`}
          aria-hidden="true"
        />
      )}
      <span>
        {!['arrow', 'small', 'plain'].includes(plain.back ?? 'row') && (
          <span aria-hidden="true" className="look-new:hidden">
            ←{' '}
          </span>
        )}
        {back.label}
      </span>
    </Link>
  )
  // The detail pages' back link is a row of its own today, spaced by the page.
  const outside = plain.back === 'row'
  return (
    <>
      {outside && backLink}
      <header
        className={`${plain.wrap ?? 'flex items-start justify-between gap-4'} look-new:flex look-new:flex-row look-new:flex-wrap look-new:items-end look-new:justify-between look-new:gap-x-6 look-new:gap-y-4`}
        data-kit="page-header"
      >
        <div className="min-w-0 look-new:flex-1 look-new:basis-[min(100%,420px)]">
          {!outside && backLink}
          {eyebrow && (
            <p className="font-subhead text-xs font-semibold uppercase tracking-[0.14em] text-charcoal look-new:text-[13px] look-new:leading-[1.3] look-new:tracking-[0.08em]">
              {eyebrow}
            </p>
          )}
          <h1
            id={id}
            className={`${plain.title ?? 'font-headline text-2xl text-brand-black'} look-new:mt-2 look-new:text-[32px] look-new:font-medium look-new:leading-[1.1] look-new:tracking-[0.02em] look-new:text-ink look-new:[overflow-wrap:anywhere] look-new:md:text-[40px]`}
          >
            {title}
          </h1>
          {sub && (
            <p
              className={`${plain.sub ?? 'mt-0.5 font-subhead text-sm text-charcoal-soft'} look-new:mt-2 look-new:max-w-prose look-new:font-body look-new:text-base look-new:leading-normal look-new:text-charcoal`}
            >
              {sub}
            </p>
          )}
          {meta && (
            <div
              className={`${plain.meta ?? 'mt-1 flex items-center gap-2'} look-new:mt-3 look-new:flex-wrap`}
            >
              {meta}
            </div>
          )}
        </div>
        {actions && (
          <div className="contents look-new:flex look-new:flex-wrap look-new:items-center look-new:gap-3">
            {actions}
          </div>
        )}
      </header>
    </>
  )
}
