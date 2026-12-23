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
 * Admin C: a row of 44px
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
}: {
  /** Names the nav, e.g. "Claim Status". */
  label: string
  tabs: FilterTab[]
  /** The href of the tab being shown. */
  current: string
  /** The "All" tab, put first with its count. */
  all?: FilterTab
  /** Views rather than statuses: one stays on screen with nothing in it. */
  keepEmpty?: boolean
}) {
  // A status with nothing in it has no tab, unless it is the one being shown.
  const list = (all ? [all, ...tabs] : tabs).filter(
    (t) => t.count !== 0 || t.href === current || keepEmpty
  )
  return (
    <nav aria-label={label} data-kit="filter-tabs">
      <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
        {list.map((t) => {
          const on = t.href === current
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={on ? 'page' : undefined}
                data-testid={t.testId}
                className={`transition-colors font-subhead mb-0 inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-full border px-4 py-2 text-base font-medium ${
                  on
                    ? 'border-ink bg-ink font-semibold text-white'
                    : 'border-[#85838A] bg-white text-ink'
                } ${FOCUS_RING}`}
              >
                {t.label}
                {t.count !== undefined && (
                  <span data-count={t.testId ? t.count : undefined} className="tabular-nums">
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
