import type { ReactNode } from 'react'

import { FOCUS_RING } from '@/components/account/refresh/look'
import { VisuallyHidden } from '@/components/signed-in/kit/VisuallyHidden'

export interface Column<T> {
  key: string
  head: string
  cell: (row: T) => ReactNode
  /** The column that names the row: a <th scope="row">. One per table. */
  rowHeader?: boolean
  /** Today's look hides this column on small screens. The new look never drops a column. */
  hideBelow?: 'md' | 'lg'
  align?: 'right'
}

const HIDE: Record<'md' | 'lg', string> = {
  md: 'hidden md:table-cell look-new:table-cell',
  lg: 'hidden lg:table-cell look-new:table-cell',
}

/**
 * Ticket 417, Q4 (Admin C): one table for every admin list and the data pages.
 *
 *   - A caption names it. Today's tables are named by aria-label, so in the
 *     plain look the caption is screen-reader only; the new look shows it.
 *   - Column heads are <th scope="col">, and one cell per row is a row header.
 *   - The action column has a name ("Action"), read by screen readers only.
 *   - On a phone, the new look turns each row into a card that keeps EVERY
 *     column (today's look drops columns there).
 *   - The scroll box is a named, focusable region, so a keyboard can scroll it
 *     and nothing pushes the page sideways (rule 13).
 *   - `hidden`: a table for screen readers only (chart values, rule 22), inside
 *     a VisuallyHidden div, never with sr-only on the table (rule 21).
 *
 * The plain classes are the header and rows copied across 17 admin pages today.
 */
export function DataTable<T>({
  caption,
  columns,
  rows,
  rowKey,
  action,
  current,
  hidden = false,
}: {
  caption: string
  columns: Column<T>[]
  rows: T[]
  rowKey: (row: T) => string
  /** The named action column. `head` is its name, e.g. "Action". */
  action?: { head: string; cell: (row: T) => ReactNode }
  /** The key of the selected row (rule 12). */
  current?: string
  hidden?: boolean
}) {
  if (hidden) {
    return (
      <VisuallyHidden>
        <table data-kit="data-table">
          <caption>{caption}</caption>
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.key} scope="col">
                  {c.head}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={rowKey(r)}>
                {columns.map((c) =>
                  c.rowHeader ? (
                    <th key={c.key} scope="row">
                      {c.cell(r)}
                    </th>
                  ) : (
                    <td key={c.key}>{c.cell(r)}</td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </VisuallyHidden>
    )
  }

  const head =
    'px-4 py-3 text-left font-subhead text-xs uppercase tracking-wide text-charcoal-soft whitespace-nowrap look-new:h-10 look-new:py-0 look-new:font-semibold look-new:tracking-[0.08em] look-new:text-charcoal'
  const cellPad = 'px-4 py-3 align-middle look-new:py-3.5'
  const nameCell = (c: Column<T>) => c.rowHeader ?? false
  const label = columns.find(nameCell) ?? columns[0]!

  return (
    <div data-kit="data-table">
      <div
        role="region"
        aria-label={caption}
        tabIndex={0}
        className={`overflow-hidden rounded-xl border border-charcoal/10 bg-white look-new:overflow-x-auto look-new:rounded-2xl look-new:border-[#E7E6EB] look-new:max-md:hidden ${FOCUS_RING}`}
      >
        <table className="w-full text-sm">
          <caption className="sr-only look-new:not-sr-only look-new:px-4 look-new:pb-2 look-new:pt-4 look-new:text-left look-new:font-headline look-new:text-[20px] look-new:font-medium look-new:leading-[1.25] look-new:tracking-normal look-new:text-ink">
            {caption}
          </caption>
          <thead>
            <tr className="border-b border-charcoal/10 bg-[#f9f9fb] look-new:border-[#E7E6EB] look-new:bg-white">
              {columns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className={`${head} ${c.hideBelow ? HIDE[c.hideBelow] : ''} ${c.align === 'right' ? 'text-right' : ''}`}
                >
                  {c.head}
                </th>
              ))}
              {action && (
                <th scope="col" className="px-4 py-3 font-normal">
                  <span className="sr-only">{action.head}</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-charcoal/5 look-new:divide-[#E7E6EB]">
            {rows.map((r) => {
              const key = rowKey(r)
              const on = key === current
              return (
                <tr
                  key={key}
                  aria-current={on ? 'true' : undefined}
                  className={`transition-colors hover:bg-[#f9f9fb] look-new:hover:bg-[#F4F4F7] ${
                    on ? 'look-new:bg-[#F4F4F7] look-new:shadow-[inset_3px_0_0_#1D1C1D]' : ''
                  }`}
                >
                  {columns.map((c) => {
                    const cls = `${cellPad} text-left ${c.hideBelow ? HIDE[c.hideBelow] : ''} ${c.align === 'right' ? 'text-right' : ''}`
                    return c.rowHeader ? (
                      <th key={c.key} scope="row" className={`${cls} font-normal look-new:font-semibold`}>
                        {c.cell(r)}
                      </th>
                    ) : (
                      <td key={c.key} className={cls}>
                        {c.cell(r)}
                      </td>
                    )
                  })}
                  {action && <td className={`${cellPad} text-right`}>{action.cell(r)}</td>}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Phone cards, new look only: every column kept, the row header as the title. */}
      <ul aria-label={caption} className="m-0 hidden list-none flex-col gap-3 p-0 look-new:max-md:flex">
        {rows.map((r) => (
          <li
            key={rowKey(r)}
            aria-current={rowKey(r) === current ? 'true' : undefined}
            className="grid gap-3 rounded-2xl border border-[#E7E6EB] bg-white p-4"
          >
            <div className="font-subhead text-base font-semibold text-ink">{label.cell(r)}</div>
            <dl className="m-0 grid gap-2">
              {columns
                .filter((c) => c !== label)
                .map((c) => (
                  <div key={c.key} className="grid gap-0.5">
                    <dt className="font-subhead text-[13px] text-charcoal">{c.head}</dt>
                    <dd className="m-0 min-w-0 font-subhead text-base text-ink">{c.cell(r)}</dd>
                  </div>
                ))}
            </dl>
            {action && <div className="flex flex-wrap gap-3">{action.cell(r)}</div>}
          </li>
        ))}
      </ul>
    </div>
  )
}
