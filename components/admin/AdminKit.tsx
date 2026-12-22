import Link from 'next/link'
import type { ComponentProps, ReactNode } from 'react'

import { FOCUS_RING } from '@/components/account/refresh/look'
import { DataTable } from '@/components/signed-in/kit/DataTable'
import { EmptyState } from '@/components/signed-in/kit/EmptyState'
import { FilterTabs, type FilterTab } from '@/components/signed-in/kit/FilterTabs'
import { statusWord } from '@/components/signed-in/kit/StatusPill'

/**
 * Ticket 426: the signed-in kit as admin uses it.
 */

/** A DataTable an admin can see; the hidden kind is for chart values. */
export function AdminTable<T>(props: Omit<ComponentProps<typeof DataTable<T>>, 'hidden'>) {
  return <DataTable<T> {...props} />
}

/** Status tabs, "All" first. */
export function AdminTabs({
  label,
  tabs,
  current,
  keepEmpty,
}: {
  label: string
  tabs: readonly FilterTab[]
  current: string
  keepEmpty?: boolean
}) {
  const isAll = (t: FilterTab) => t.label === 'All'
  const list = [...tabs.filter(isAll), ...tabs.filter((t) => !isAll(t))]
  return (
    <FilterTabs label={label} tabs={list} current={current} keepEmpty={keepEmpty} />
  )
}

/** Nothing at all on a single page. */
export function AdminPager({
  page,
  pages,
  total,
  href,
}: {
  page: number
  pages: number
  total: number | null
  href: (page: number) => string
}) {
  if (pages <= 1) return null
  const link = `border look-new:inline-flex look-new:min-h-11 look-new:items-center look-new:rounded-full look-new:border-[#85838A] look-new:bg-white look-new:px-5 look-new:text-base look-new:font-semibold look-new:text-ink look-new:hover:bg-[#F4F4F7] ${FOCUS_RING}`
  return (
    <nav
      aria-label="Pages"
      className={`flex items-center justify-between look-new:mt-4 look-new:flex-wrap look-new:gap-3 look-new:border-t-0 look-new:p-0`}
    >
      <p
        className={`font-body text-xs text-charcoal-soft look-new:font-subhead look-new:text-sm look-new:text-charcoal`}
      >
        {`Page ${page} of ${pages} · ${total ?? 0} Total`}
      </p>
      <div className="flex gap-2">
        {page > 1 && (
          <Link href={href(page - 1)} className={link}>
            Previous
          </Link>
        )}
        {page < pages && (
          <Link href={href(page + 1)} className={link}>
            Next
          </Link>
        )}
      </div>
    </nav>
  )
}

/**
 * Nothing in this list: a title with one line under it (rule 39).
 */
export function AdminEmpty({
  title,
  body = 'Nothing has this status right now.',
  ...rest
}: Omit<ComponentProps<typeof EmptyState>, 'body'> & { body?: string }) {
  return <EmptyState {...rest} title={title} body={body} />
}

/**
 * A number beside a heading: "· 3", which keeps brackets out of labels
 * (rule 34).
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
  return <>{`${lead}· ${n.toLocaleString('en-US')}${word}`}</>
}

/**
 * One fact on a detail page: the label and what it says. On a phone the value
 * sits under its label so it keeps the width.
 */
export function AdminRow({
  label,
  value,
  empty = '—',
}: {
  label: string
  value?: ReactNode
  empty?: string
}) {
  return (
    <div
      className={`flex gap-4 py-2 border-b border-charcoal/8 last:border-0 look-new:border-[#E7E6EB] look-new:py-3 look-new:max-md:flex-col look-new:max-md:gap-1`}
    >
      <dt
        className={`w-36 shrink-0 font-subhead text-xs text-charcoal-soft pt-0.5 look-new:w-40 look-new:text-sm look-new:normal-case look-new:tracking-normal look-new:text-charcoal`}
      >
        {label}
      </dt>
      <dd
        className={`flex-1 font-body text-sm text-brand-black look-new:min-w-0 look-new:break-words look-new:text-base look-new:text-ink`}
      >
        {value ?? <span className="text-charcoal-faint look-new:text-charcoal">{empty}</span>}
      </dd>
    </div>
  )
}

/**
 * A stored value as words: "seo_title" reads "SEO Title". A raw value is never
 * printed (rule 35).
 */
export function storedWord(value: string): string {
  return statusWord(value).replace(/\bSeo\b/g, 'SEO')
}
