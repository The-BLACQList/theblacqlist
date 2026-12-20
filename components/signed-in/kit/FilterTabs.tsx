import Link from 'next/link'

import { FOCUS_RING } from '@/components/account/refresh/look'

export interface FilterTab {
  label: string
  href: string
  count?: number
}

/**
 * Ticket 417: the status filter over a list or queue. Each one is a link, so
 * the current one says aria-current="page".
 *
 * Today's look is the underlined tab strip copied across admin (amber edge
 * under the current tab, no counts). The new look (Admin C) is a row of 44px
 * chips: "All" first with its count, the current one filled in ink, and a
 * zero chip hidden unless it is the current one (rule 39). A count is its own
 * number, never in brackets (rule 34).
 */
export function FilterTabs({
  label,
  tabs,
  current,
  all,
}: {
  /** Names the nav, e.g. "Claim Status". */
  label: string
  tabs: FilterTab[]
  /** The href of the tab being shown. */
  current: string
  /** The "All" tab. The new look puts it first, with its count. */
  all?: FilterTab
}) {
  const list = all ? [{ ...all, isAll: true }, ...tabs.map((t) => ({ ...t, isAll: false }))] : tabs.map((t) => ({ ...t, isAll: false }))
  return (
    <nav aria-label={label} data-kit="filter-tabs">
      <ul className="m-0 flex list-none gap-1 overflow-x-auto border-b border-charcoal/10 p-0 look-new:flex-wrap look-new:gap-2 look-new:overflow-visible look-new:border-b-0">
        {list.map((t) => {
          const on = t.href === current
          const zero = t.count === 0 && !on
          return (
            <li key={t.href} className={`${t.isAll ? 'hidden look-new:block' : ''} ${zero ? 'look-new:hidden' : ''}`.trim() || undefined}>
              <Link
                href={t.href}
                aria-current={on ? 'page' : undefined}
                className={`-mb-px inline-flex items-center gap-2 border-b-2 px-4 py-2 font-subhead text-sm font-semibold whitespace-nowrap transition-colors look-new:mb-0 look-new:min-h-11 look-new:rounded-full look-new:border look-new:text-base look-new:font-medium ${
                  on
                    ? 'border-amber-gold text-amber look-new:border-ink look-new:bg-ink look-new:font-semibold look-new:text-white'
                    : 'border-transparent text-charcoal-soft hover:text-brand-black look-new:border-[#85838A] look-new:bg-white look-new:text-ink'
                } ${FOCUS_RING}`}
              >
                {t.label}
                {t.count !== undefined && (
                  <span className="hidden tabular-nums look-new:inline">{t.count}</span>
                )}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
