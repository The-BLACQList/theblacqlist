'use client'

import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'

import { FOCUS_RING } from '@/components/account/refresh/look'
import { useDecisionToasts } from '@/components/admin/refresh/DecisionToasts'
import { saveShortcuts, shortcutFor, useShortcuts } from '@/components/admin/refresh/shortcuts'

const shown = (el: Element) => el.getClientRects().length > 0

/** The rows on screen. A table and its phone cards are both in the page. */
export function queueRows(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>('[data-queue-row]')].filter(shown)
}

/** Focus a row's own link or button. A card with several gets the focus itself. */
export function focusRow(row: HTMLElement) {
  const open = row.querySelector<HTMLElement>('[data-queue-open] :is(a[href],button)')
  const target = open ?? row
  if (!open && !row.hasAttribute('tabindex')) row.tabIndex = -1
  target.focus({ preventScroll: true })
  row.scrollIntoView({ block: 'nearest' })
  return target
}

function focusTitle(title: HTMLElement | null) {
  if (!title) return
  title.tabIndex = -1
  title.focus()
}

const typingIn = (el: EventTarget) =>
  el instanceof HTMLElement &&
  (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))

/**
 * Ticket 428 (T05): J and K move through a queue, only while the focus is in
 * the list. `onKey` adds a list's own keys (A and R on Receipts). It also takes
 * the focus back after a decision: to the next row, or the page title when the
 * list is empty.
 */
export function QueueList({
  children,
  keys,
  onMove,
  focusInstead,
  className,
}: {
  children: ReactNode
  keys?: Record<string, () => void>
  /** Runs when J or K lands on a row. */
  onMove?: (key: string) => void
  /** What gets the focus when the list is off screen (one receipt on a phone). */
  focusInstead?: () => HTMLElement | null
  className?: string
}) {
  const root = useRef<HTMLDivElement>(null)
  const on = useShortcuts()
  const { focus, takeFocus } = useDecisionToasts()
  const instead = useRef(focusInstead)
  useEffect(() => {
    instead.current = focusInstead
  })

  useEffect(() => {
    const wanted = takeFocus(focus)
    if (!wanted) return
    let tries = 0
    let timer: ReturnType<typeof setTimeout>
    const attempt = () => {
      const box = root.current
      if (!box) return
      const other = shown(box) ? null : instead.current?.()
      if (other) return focusTitle(other)
      const rows = queueRows(box)
      const row = rows.find((r) => r.dataset.queueRow === wanted.row)
      // An undone row comes back with the refresh, a moment after the answer.
      if (!row && wanted.row !== null && tries++ < 15) {
        timer = setTimeout(attempt, 100)
        return
      }
      const target = row ?? rows[0]
      if (target) focusRow(target)
      else focusTitle(document.querySelector<HTMLElement>('main h1'))
    }
    // After the paint, so a list that just opened is laid out.
    timer = setTimeout(attempt, 0)
    return () => clearTimeout(timer)
  }, [focus, takeFocus])

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.defaultPrevented || !root.current) return
    const key = shortcutFor(e, {
      on,
      typing: typingIn(e.target),
      keys: ['j', 'k', ...Object.keys(keys ?? {})],
    })
    if (!key) return
    e.preventDefault()
    if (key !== 'j' && key !== 'k') {
      keys?.[key]?.()
      return
    }
    const rows = queueRows(root.current)
    const at = rows.findIndex((r) => r.contains(document.activeElement))
    const next = at < 0 ? rows[0] : rows[at + (key === 'j' ? 1 : -1)]
    if (!next) return
    focusRow(next)
    onMove?.(next.dataset.queueRow ?? '')
  }

  return (
    <div ref={root} onKeyDown={onKeyDown} className={className}>
      {children}
    </div>
  )
}

export interface KeyHint {
  /** ["J", "K"] */
  keys: string[]
  /** "Move" */
  word: string
}

export const MOVE_KEYS: KeyHint[] = [{ keys: ['J', 'K'], word: 'Move' }]
export const OPEN_KEYS: KeyHint[] = [...MOVE_KEYS, { keys: ['Enter'], word: 'Open' }]
export const DECIDE_KEYS: KeyHint[] = [
  { keys: ['A'], word: 'Approve' },
  { keys: ['R'], word: 'Reject' },
  { keys: ['J'], word: 'Next' },
]

const CAP =
  'inline-flex h-7 min-w-7 items-center justify-center rounded-lg border border-[#85838A] bg-white px-1.5 font-subhead text-[13px] font-semibold text-ink'

/** The line beside the tabs. Phones have no keys to press, so it starts at md. */
export function ShortcutLine({ hints }: { hints: KeyHint[] }) {
  const on = useShortcuts()
  return (
    <div className="hidden flex-wrap items-center gap-x-3 gap-y-1 font-subhead text-sm text-charcoal md:flex">
      {on && (
        <p className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1">
          {hints.map((h) => (
            <span key={h.word} className="inline-flex items-center gap-1.5">
              {h.keys.map((k) => (
                <kbd key={k} className={CAP}>
                  {k}
                </kbd>
              ))}
              {h.word}
            </span>
          ))}
          <span>when the list is focused.</span>
        </p>
      )}
      <p className="m-0 flex items-center gap-1.5">
        Shortcuts: {on ? 'On' : 'Off'} <span aria-hidden="true">·</span>
        <button
          type="button"
          aria-label={on ? 'Turn Off Shortcuts' : 'Turn On Shortcuts'}
          onClick={() => saveShortcuts(!on)}
          className={`inline-flex min-h-11 items-center rounded-lg px-1 font-semibold text-amber underline underline-offset-4 hover:text-ink ${FOCUS_RING}`}
        >
          {on ? 'Turn Off' : 'Turn On'}
        </button>
      </p>
    </div>
  )
}

/** The tabs on the left, the shortcut line on the right. */
export function QueueBar({ tabs, hints }: { tabs: ReactNode; hints?: KeyHint[] }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      {tabs}
      {hints && <ShortcutLine hints={hints} />}
    </div>
  )
}
