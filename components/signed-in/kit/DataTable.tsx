import { Fragment, type ReactNode } from 'react'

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
  /** Extra classes for one column's head and cells, e.g. a width. */
  headClass?: string
  cellClass?: string
  /** What this column is on a phone card: a tag beside the title, not a row. */
  cardTag?: (row: T) => ReactNode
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
 *   - Below 1280px the menu leaves about 690px, so cells sit closer together and
 *     the action column is not cut off.
 *   - `hidden`: a table for screen readers only (chart values, rule 22), inside
 *     a VisuallyHidden div, never with sr-only on the table (rule 21).
 *
 * The plain classes are the header and rows copied across 17 admin pages today.
 * Ticket 426 moved those pages here, so `plain` carries a page's own classes
 * where they differ, and `newLook` (false while FEATURE_SIGNED_IN_REFRESH is
 * off) leaves the phone cards out of the page altogether.
 */
export function DataTable<T>({
  caption,
  columns,
  rows,
  rowKey,
  action,
  current,
  hidden = false,
  newLook = true,
  showCaption = true,
  rowClass,
  detail,
  footer,
  cardSide = false,
  plain = {},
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
  newLook?: boolean
  /** False where a heading right above already names the table. */
  showCaption?: boolean
  rowClass?: (row: T) => string
  /** A second row under this one, across the table (the correction reports). */
  detail?: (row: T) => ReactNode
  /** The pager. Inside the panel today, under the table or cards in the new look. */
  footer?: ReactNode
  /** Phone cards with each value beside its label, for lists of short facts. */
  cardSide?: boolean
  plain?: {
    panel?: string
    table?: string
    headRow?: string
    head?: string
    cell?: string
    row?: string
    body?: string
  }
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

  const head = `${plain.head ?? 'px-4 py-3 font-subhead text-xs uppercase tracking-wide text-charcoal-soft'} look-new:h-10 look-new:whitespace-nowrap look-new:px-4 look-new:max-xl:px-2.5 look-new:py-0 look-new:font-semibold look-new:tracking-[0.08em] look-new:text-charcoal`
  const cellPad = `${plain.cell ?? 'px-4 py-3'} look-new:px-4 look-new:py-3.5 look-new:max-xl:px-2.5`
  const side = (c: Column<T>) => (c.align === 'right' ? 'text-right' : 'text-left')
  const hide = (c: Column<T>) => (c.hideBelow ? HIDE[c.hideBelow] : '')
  const label = columns.find((c) => c.rowHeader) ?? columns[0]!
  const span = columns.length + (action ? 1 : 0)
  const region = newLook ? { role: 'region', 'aria-label': caption, tabIndex: 0 } : {}

  return (
    <div data-kit="data-table">
      <div
        {...region}
        className={`${plain.panel ?? 'overflow-hidden rounded-xl border border-charcoal/10 bg-white'} relative look-new:overflow-x-auto look-new:rounded-2xl look-new:border look-new:border-[#E7E6EB] look-new:bg-white look-new:max-md:hidden ${newLook ? FOCUS_RING : ''}`}
      >
        <table className={plain.table ?? 'w-full text-sm'}>
          <caption
            className={
              showCaption
                ? 'sr-only look-new:not-sr-only look-new:px-4 look-new:max-xl:px-2.5 look-new:pb-2 look-new:pt-4 look-new:text-left look-new:font-headline look-new:text-[20px] look-new:font-medium look-new:leading-[1.25] look-new:tracking-normal look-new:text-ink'
                : 'sr-only'
            }
          >
            {caption}
          </caption>
          <thead>
            <tr
              className={`${plain.headRow ?? 'border-b border-charcoal/10 bg-[#f9f9fb]'} look-new:border-[#E7E6EB] look-new:bg-white`}
            >
              {columns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className={`${side(c)} ${head} ${hide(c)} ${c.headClass ?? ''}`}
                >
                  {c.head}
                </th>
              ))}
              {action && (
                <th scope="col" className={`${plain.cell ?? 'px-4 py-3'} font-normal`}>
                  <span className="sr-only">{action.head}</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody
            className={`${plain.body ?? 'divide-y divide-charcoal/5'} look-new:divide-[#E7E6EB]`}
          >
            {rows.map((r) => {
              const key = rowKey(r)
              const on = key === current
              const more = detail?.(r)
              return (
                <Fragment key={key}>
                  <tr
                    data-queue-row={newLook ? key : undefined}
                    aria-current={on ? 'true' : undefined}
                    className={`${plain.row ?? 'transition-colors hover:bg-[#f9f9fb]'} look-new:hover:bg-[#F4F4F7] look-new:focus-within:bg-[#F4F4F7] look-new:focus-within:shadow-[inset_3px_0_0_#1D1C1D] ${
                      on ? 'look-new:bg-[#F4F4F7] look-new:shadow-[inset_3px_0_0_#1D1C1D]' : ''
                    } ${rowClass?.(r) ?? ''}`.trim()}
                  >
                    {columns.map((c) => {
                      const cls = `${side(c)} ${cellPad} ${hide(c)} ${c.cellClass ?? ''}`
                      return c.rowHeader ? (
                        <th
                          key={c.key}
                          scope="row"
                          className={`${cls} font-normal look-new:font-semibold`}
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
                        className={`${cellPad} text-right look-new:whitespace-nowrap`}
                        data-queue-open=""
                      >
                        {action.cell(r)}
                      </td>
                    )}
                  </tr>
                  {more && (
                    <tr>
                      <td colSpan={span} className="px-4 pb-3 look-new:pb-4">
                        {more}
                      </td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
          </tbody>
        </table>
        {!newLook && footer}
      </div>

      {/* Phone cards, new look only: every column kept, the row header as the title. */}
      {newLook && (
        <ul
          aria-label={caption}
          className="m-0 hidden list-none flex-col gap-3 p-0 look-new:max-md:flex"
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
      )}
      {newLook && footer}
    </div>
  )
}
