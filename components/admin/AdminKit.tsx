import Link from 'next/link'
import type { ComponentProps, ReactNode } from 'react'

import { FOCUS_RING } from '@/components/account/refresh/look'
import { DataTable } from '@/components/signed-in/kit/DataTable'
import { EmptyState } from '@/components/signed-in/kit/EmptyState'
import { FilterTabs, type FilterTab } from '@/components/signed-in/kit/FilterTabs'
import { ReviewCard } from '@/components/signed-in/kit/ReviewCard'
import { statusWord } from '@/components/signed-in/kit/StatusPill'
import { isFeatureEnabled } from '@/lib/env'

/**
 * Ticket 426: the signed-in kit as admin uses it. Server components, because
 * each reads FEATURE_SIGNED_IN_REFRESH, so the parts that exist only in the new
 * look (phone cards, All first) are not in the page at all while it is off.
 */

/** A DataTable that draws today's table alone while the flag is off. */
export function AdminTable<T>(
  props: Omit<ComponentProps<typeof DataTable<T>>, 'newLook' | 'hidden'>
) {
  return <DataTable<T> {...props} newLook={isFeatureEnabled('signedInRefresh')} />
}

/** A ReviewCard in today's order while the flag is off. */
export function AdminReviewCard(props: Omit<ComponentProps<typeof ReviewCard>, 'newLook'>) {
  return <ReviewCard {...props} newLook={isFeatureEnabled('signedInRefresh')} />
}

/** Status tabs in the page's own order today, "All" first in the new look. */
export function AdminTabs({
  label,
  tabs,
  current,
  keepEmpty,
  plain,
}: {
  label: string
  tabs: readonly FilterTab[]
  current: string
  keepEmpty?: boolean
  plain?: ComponentProps<typeof FilterTabs>['plain']
}) {
  const isAll = (t: FilterTab) => t.label === 'All'
  const list = isFeatureEnabled('signedInRefresh')
    ? [...tabs.filter(isAll), ...tabs.filter((t) => !isAll(t))]
    : [...tabs]
  return (
    <FilterTabs label={label} tabs={list} current={current} keepEmpty={keepEmpty} plain={plain} />
  )
}

const PLAIN_PAGER = {
  /** In the table's own panel. */
  panel: {
    wrap: 'flex items-center justify-between px-4 py-3 border-t border-charcoal/10',
    link: 'px-3 py-1.5 rounded border border-charcoal/15 font-subhead text-xs text-brand-black hover:border-amber-gold/40',
    prev: '← Prev',
    next: 'Next →',
  },
  /** Under a queue. */
  below: {
    wrap: 'flex items-center justify-between',
    link: 'px-3 py-1.5 rounded-lg border border-charcoal/15 font-subhead text-xs font-semibold text-charcoal hover:bg-charcoal/5 transition-colors',
    prev: 'Previous',
    next: 'Next',
  },
  /** Under the message and review reports, which never said the total. */
  quiet: {
    wrap: 'flex items-center justify-between',
    link: 'px-3 py-1.5 rounded-lg border border-charcoal/15 font-subhead text-xs font-semibold text-charcoal-soft hover:text-brand-black',
    prev: 'Previous',
    next: 'Next',
  },
} as const

/** Nothing at all on a single page. */
export function AdminPager({
  page,
  pages,
  total,
  href,
  plain = 'panel',
}: {
  page: number
  pages: number
  total: number | null
  href: (page: number) => string
  plain?: keyof typeof PLAIN_PAGER
}) {
  if (pages <= 1) return null
  const on = isFeatureEnabled('signedInRefresh')
  const p = PLAIN_PAGER[plain]
  const link = `${p.link} look-new:inline-flex look-new:min-h-11 look-new:items-center look-new:rounded-full look-new:border-[#85838A] look-new:bg-white look-new:px-5 look-new:text-base look-new:font-semibold look-new:text-ink look-new:hover:bg-[#F4F4F7] ${FOCUS_RING}`
  return (
    <nav
      aria-label="Pages"
      className={`${p.wrap} look-new:mt-4 look-new:flex-wrap look-new:gap-3 look-new:border-t-0 look-new:p-0`}
    >
      <p
        className={`${plain === 'quiet' ? 'font-subhead' : 'font-body'} text-xs text-charcoal-soft look-new:font-subhead look-new:text-sm look-new:text-charcoal`}
      >
        {on
          ? `Page ${page} of ${pages} · ${total ?? 0} Total`
          : plain === 'panel'
            ? `${total} total · page ${page} of ${pages}`
            : plain === 'quiet'
              ? `Page ${page} of ${pages}`
              : `Page ${page} of ${pages} · ${total} total`}
      </p>
      <div className="flex gap-2">
        {page > 1 && (
          <Link href={href(page - 1)} className={link}>
            {on ? 'Previous' : p.prev}
          </Link>
        )}
        {page < pages && (
          <Link href={href(page + 1)} className={link}>
            {on ? 'Next' : p.next}
          </Link>
        )}
      </div>
    </nav>
  )
}

/**
 * Nothing in this list. `plain` is today's sentence; the new look says it as a
 * title with one line under it (rule 39).
 */
export function AdminEmpty({
  title,
  plain,
  body = 'Nothing has this status right now.',
  ...rest
}: Omit<ComponentProps<typeof EmptyState>, 'body'> & { plain: string; body?: string }) {
  return (
    <EmptyState {...rest} title={title} body={isFeatureEnabled('signedInRefresh') ? body : plain} />
  )
}

/**
 * A number beside a heading: "(3)" today, "· 3" in the new look, which keeps
 * brackets out of labels (rule 34).
 */
export function AdminCount({
  n,
  word = '',
  lead = ' ',
}: {
  n: number
  word?: string
  /** '' where the page already leaves the space. */
  lead?: string
}) {
  if (!isFeatureEnabled('signedInRefresh')) return <>{`${lead}(${n}${word})`}</>
  return <>{`${lead}· ${n.toLocaleString('en-US')}${word}`}</>
}

/**
 * One fact on a detail page: the label and what it says. Side by side today;
 * on a phone the new look puts the value under its label so it keeps the width.
 */
export function AdminRow({
  label,
  value,
  empty = '—',
  plain = {},
}: {
  label: string
  value?: ReactNode
  empty?: string
  plain?: { row?: string; dt?: string; dd?: string }
}) {
  return (
    <div
      className={`${plain.row ?? 'flex gap-4 py-2 border-b border-charcoal/8 last:border-0'} look-new:border-[#E7E6EB] look-new:py-3 look-new:max-md:flex-col look-new:max-md:gap-1`}
    >
      <dt
        className={`${plain.dt ?? 'w-36'} shrink-0 font-subhead text-xs text-charcoal-soft pt-0.5 look-new:w-40 look-new:text-sm look-new:normal-case look-new:tracking-normal look-new:text-charcoal`}
      >
        {label}
      </dt>
      <dd
        className={`${plain.dd ?? 'flex-1'} font-body text-sm text-brand-black look-new:min-w-0 look-new:break-words look-new:text-base look-new:text-ink`}
      >
        {value ?? <span className="text-charcoal-faint look-new:text-charcoal">{empty}</span>}
      </dd>
    </div>
  )
}

/**
 * A stored value shown as itself: "seo_title" today, "SEO Title" in the new
 * look, which never prints a raw value (rule 35).
 */
export function storedWord(value: string): string {
  if (!isFeatureEnabled('signedInRefresh')) return value
  return statusWord(value).replace(/\bSeo\b/g, 'SEO')
}
