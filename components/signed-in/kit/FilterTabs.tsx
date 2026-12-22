import Link from 'next/link'

import { FOCUS_RING } from '@/components/account/refresh/look'

export interface FilterTab {
  label: string
  href: string
  count?: number
  /** A test id on the chip; its count then says data-count too (ticket 430). */
  testId?: string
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
  keepEmpty = false,
  plain = {},
}: {
  /** Names the nav, e.g. "Claim Status". */
  label: string
  tabs: FilterTab[]
  /** The href of the tab being shown. */
  current: string
  /** The "All" tab. The new look puts it first, with its count. */
  all?: FilterTab
  /** Views rather than statuses: one stays on screen with nothing in it. */
  keepEmpty?: boolean
  /** Today's classes, where a page's strip differs from the shared one. */
  plain?: { list?: string; tab?: string; on?: string; off?: string; count?: string }
}) {
  const list0 = plain.list ?? 'flex gap-1 border-b border-charcoal/10'
  const tab0 = plain.tab ?? '-mb-px border-b-2 px-4 py-2 font-subhead text-sm font-semibold'
  const on0 = plain.on ?? 'border-amber-gold text-amber'
  const off0 = plain.off ?? 'border-transparent text-charcoal-soft hover:text-brand-black'
  const list = all
    ? [{ ...all, isAll: true }, ...tabs.map((t) => ({ ...t, isAll: false }))]
    : tabs.map((t) => ({ ...t, isAll: false }))
  return (
    <nav aria-label={label} data-kit="filter-tabs">
      <ul
        className={`m-0 list-none p-0 ${list0} look-new:flex-wrap look-new:gap-2 look-new:border-b-0`}
      >
        {list.map((t) => {
          const on = t.href === current
          const zero = t.count === 0 && !on && !keepEmpty
          return (
            <li
              key={t.href}
              className={`${t.isAll ? 'hidden' : 'contents'} ${zero ? 'look-new:hidden' : 'look-new:block'}`}
            >
              <Link
                href={t.href}
                aria-current={on ? 'page' : undefined}
                data-testid={t.testId}
                className={`block transition-colors ${tab0} look-new:mb-0 look-new:inline-flex look-new:min-h-11 look-new:items-center look-new:gap-2 look-new:whitespace-nowrap look-new:rounded-full look-new:border look-new:px-4 look-new:py-2 look-new:text-base look-new:font-medium ${
                  on
                    ? `${on0} look-new:border-ink look-new:bg-ink look-new:font-semibold look-new:text-white`
                    : `${off0} look-new:border-[#85838A] look-new:bg-white look-new:text-ink`
                } ${FOCUS_RING}`}
              >
                {t.label}
                {t.count !== undefined && (
                  <span
                    data-count={t.testId ? t.count : undefined}
                    className={`${plain.count ?? 'hidden'} tabular-nums look-new:inline look-new:opacity-100`}
                  >
                    {t.count}
                  </span>
                )}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
