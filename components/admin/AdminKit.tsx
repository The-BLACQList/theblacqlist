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
  return <FilterTabs label={label} tabs={list} current={current} keepEmpty={keepEmpty} />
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
  const link = `border inline-flex min-h-11 items-center rounded-full border-[#85838A] bg-white px-5 text-base font-semibold text-ink hover:bg-[#F4F4F7] ${FOCUS_RING}`
  return (
    <nav
      aria-label="Pages"
      className={`flex items-center justify-between mt-4 flex-wrap gap-3 border-t-0 p-0`}
    >
      <p className={`font-subhead text-sm text-charcoal`}>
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
      className={`flex gap-4 border-b last:border-0 border-[#E7E6EB] py-3 max-md:flex-col max-md:gap-1`}
    >
      <dt
        className={`shrink-0 font-subhead pt-0.5 w-40 text-sm normal-case tracking-normal text-charcoal`}
      >
        {label}
      </dt>
      <dd className={`flex-1 font-body min-w-0 break-words text-base text-ink`}>
        {value ?? <span className="text-charcoal">{empty}</span>}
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
