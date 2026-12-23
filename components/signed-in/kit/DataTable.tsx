import { Fragment, type ReactNode } from 'react'

import { FOCUS_RING } from '@/components/account/refresh/look'
import { VisuallyHidden } from '@/components/signed-in/kit/VisuallyHidden'

export interface Column<T> {
  key: string
  head: string
  cell: (row: T) => ReactNode
  /** The column that names the row: a <th scope="row">. One per table. */
  rowHeader?: boolean
  align?: 'right'
  /** Extra classes for one column's head and cells, e.g. a width. */
  headClass?: string
  cellClass?: string
  /** What this column is on a phone card: a tag beside the title, not a row. */
  cardTag?: (row: T) => ReactNode
}

/**
 * Ticket 417, Q4 (Admin C): one table for every admin list and the data pages.
 *
 *   - A caption names it. `showCaption={false}` keeps it for screen readers only.
 *   - Column heads are <th scope="col">, and one cell per row is a row header.
 *   - The action column has a name ("Action"), read by screen readers only.
 *   - On a phone each row becomes a card that keeps EVERY column.
 *   - The scroll box is a named, focusable region, so a keyboard can scroll it
 *     and nothing pushes the page sideways (rule 13).
 *   - Below 1280px the menu leaves about 690px, so cells sit closer together and
 *     the action column is not cut off.
 *   - `hidden`: a table for screen readers only (chart values, rule 22), inside
 *     a VisuallyHidden div, never with sr-only on the table (rule 21).
 */
export function DataTable<T>({
  caption,
  columns,
  rows,
  rowKey,
  action,
  current,
  hidden = false,
  showCaption = true,
  rowClass,
  detail,
  footer,
  cardSide = false,
  tableClass = '',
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
  /** False where a heading right above already names the table. */
  showCaption?: boolean
  rowClass?: (row: T) => string
  /** A second row under this one, across the table (the correction reports). */
  detail?: (row: T) => ReactNode
  /** The pager, under the table or cards. */
  footer?: ReactNode
  /** Phone cards with each value beside its label, for lists of short facts. */
  cardSide?: boolean
  /** Extra classes for the table itself, e.g. a least width. */
  tableClass?: string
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
                  )
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </VisuallyHidden>
    )
  }

  const head = `font-subhead text-xs uppercase h-10 whitespace-nowrap px-4 max-xl:px-2.5 py-0 font-semibold tracking-[0.08em] text-charcoal`
  const cellPad = `px-4 py-3.5 max-xl:px-2.5`
  const side = (c: Column<T>) => (c.align === 'right' ? 'text-right' : 'text-left')
  const label = columns.find((c) => c.rowHeader) ?? columns[0]!
  const span = columns.length + (action ? 1 : 0)
  const region = { role: 'region', 'aria-label': caption, tabIndex: 0 }

  return (
    <div data-kit="data-table">
      <div
        {...region}
        className={`relative overflow-x-auto overflow-y-hidden rounded-2xl border border-[#E7E6EB] bg-white max-md:hidden ${FOCUS_RING}`}
      >
        <table className={`w-full text-sm ${tableClass}`.trim()}>
          <caption
            className={
              showCaption
                ? 'px-4 max-xl:px-2.5 pb-2 pt-4 text-left font-headline text-[20px] font-medium leading-[1.25] tracking-normal text-ink'
                : 'sr-only'
            }
          >
            {caption}
          </caption>
          <thead>
            <tr
              className="border-b border-[#E7E6EB] bg-white"
            >
              {columns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className={`${side(c)} ${head} ${c.headClass ?? ''}`}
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
          <tbody
            className="divide-y divide-[#E7E6EB]"
          >
            {rows.map((r) => {
              const key = rowKey(r)
              const on = key === current
              const more = detail?.(r)
              return (
                <Fragment key={key}>
                  <tr
                    data-queue-row={key}
                    aria-current={on ? 'true' : undefined}
                    className={`transition-colors hover:bg-[#F4F4F7] focus-within:bg-[#F4F4F7] focus-within:shadow-[inset_3px_0_0_#1D1C1D] ${
                      on ? 'bg-[#F4F4F7] shadow-[inset_3px_0_0_#1D1C1D]' : ''
                    } ${rowClass?.(r) ?? ''}`.trim()}
                  >
                    {columns.map((c) => {
                      const cls = `${side(c)} ${cellPad} ${c.cellClass ?? ''}`
                      return c.rowHeader ? (
                        <th
                          key={c.key}
                          scope="row"
                          className={`${cls} font-semibold`}
                        >
                          {c.cell(r)}
                        </th>
                      ) : (
                        <td key={c.key} className={cls}>
                          {c.cell(r)}
                        </td>
                      )
                    })}
                    {action && (
                      <td
                        className={`${cellPad} text-right whitespace-nowrap`}
                        data-queue-open=""
                      >
                        {action.cell(r)}
                      </td>
                    )}
                  </tr>
                  {more && (
                    <tr>
                      <td colSpan={span} className="px-4 pb-4">
                        {more}
                      </td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Phone cards: every column kept, the row header as the title. */}
      <ul
        aria-label={caption}
        className="m-0 hidden list-none flex-col gap-3 p-0 max-md:flex"
      >
        {rows.map((r) => {
          const more = detail?.(r)
          return (
            <li
              key={rowKey(r)}
              data-queue-row={rowKey(r)}
              aria-current={rowKey(r) === current ? 'true' : undefined}
              className="grid min-w-0 gap-3 rounded-2xl border border-[#E7E6EB] bg-white p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                <div className="min-w-0 break-words font-subhead text-base font-semibold text-ink">
                  {label.cell(r)}
                </div>
                {columns.map((c) => c.cardTag && <Fragment key={c.key}>{c.cardTag(r)}</Fragment>)}
              </div>
              <dl className="m-0 grid gap-2">
                {columns
                  .filter((c) => c !== label && !c.cardTag)
                  .map((c) => (
                    <div
                      key={c.key}
                      className={
                        cardSide
                          ? 'flex flex-wrap justify-between gap-x-4 [&>dd]:text-right'
                          : 'grid gap-0.5'
                      }
                    >
                      <dt className="font-subhead text-[13px] text-charcoal">{c.head}</dt>
                      <dd className="m-0 min-w-0 break-words font-subhead text-base text-ink">
                        {c.cell(r)}
                      </dd>
                    </div>
                  ))}
              </dl>
              {more}
              {action && (
                <div className="flex flex-wrap gap-3" data-queue-open="">
                  {action.cell(r)}
                </div>
              )}
            </li>
          )
        })}
      </ul>
      {footer}
    </div>
  )
}
