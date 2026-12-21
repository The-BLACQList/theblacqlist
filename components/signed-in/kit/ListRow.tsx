import Link from 'next/link'
import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'

import { CARD_RADIUS, FOCUS_RING } from '@/components/account/refresh/look'

/**
 * Ticket 417: rows in one card, from member/AccountRows (409). The plain
 * classes are AccountRows as it ships today. The new look moves the title from
 * 15px to the 16px row title (N2) and lets a row carry a second line, a tag or
 * pill, and its own secondary actions (rule 11: per-row actions are secondary).
 *
 * A row with an href is one 56px link with a chevron. A row with actions is
 * not a link, so its buttons are never nested inside one.
 */
export function ListRows({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <ul
      aria-label={label}
      data-kit="list-rows"
      className={`m-0 list-none divide-y divide-[#E7E6EB] border border-[#E7E6EB] bg-white p-0 ${CARD_RADIUS}`}
    >
      {children}
    </ul>
  )
}

const TITLE =
  'min-w-0 truncate font-subhead text-[15px] font-semibold text-ink look-new:text-base look-new:whitespace-normal'
const META = 'shrink-0 font-subhead text-sm'

export function ListRow({
  title,
  href,
  sub,
  meta,
  strong = false,
  badge,
  actions,
  media,
  current = false,
}: {
  title: string
  href?: string
  /** A second line: meta size, Charcoal. */
  sub?: ReactNode
  /** The count or status on the right ("3 Saved", "None Yet"). */
  meta?: ReactNode
  /** Meta in ink and 600, for a value that needs the eye. */
  strong?: boolean
  /** A StatusPill or Tag beside the title. */
  badge?: ReactNode
  /** Secondary actions, on rows with no href. */
  actions?: ReactNode
  /** A real photo only (DR-002), 56px, 8px corners. */
  media?: ReactNode
  /** The selected row (rule 12): a tint, a left edge and 600, never a box. */
  current?: boolean
}) {
  const selected = current
    ? 'look-new:bg-[#F4F4F7] look-new:shadow-[inset_3px_0_0_#1D1C1D]'
    : ''
  const body = (
    <>
      {media}
      {/* A 12rem basis, so a row's actions wrap under the words on a phone instead of squeezing them. */}
      <span className="flex min-w-0 flex-1 flex-col look-new:basis-48">
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className={`${TITLE} ${href ? 'underline-offset-4 group-hover:underline' : ''}`}>{title}</span>
          {badge}
        </span>
        {sub && <span className="font-subhead text-sm text-charcoal">{sub}</span>}
      </span>
      {meta && <span className={`${META} ${strong ? 'font-semibold text-ink' : 'text-charcoal'}`}>{meta}</span>}
    </>
  )
  return (
    <li aria-current={current ? 'true' : undefined} className={selected} data-kit="list-row">
      {href ? (
        <Link href={href} className={`group flex min-h-14 items-center gap-3 px-4 py-2 md:px-5 look-new:gap-4 ${FOCUS_RING}`}>
          {body}
          <ChevronRight className="size-4 shrink-0 text-ink" aria-hidden="true" />
        </Link>
      ) : (
        <div className="flex min-h-14 flex-wrap items-center gap-3 px-4 py-2 md:px-5 look-new:gap-x-4">
          {body}
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
    </li>
  )
}
