'use client'

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'

import { cn } from '@/lib/utils'

/** The Quick Bar's pill: 44px tall, filled black when on (same look as the map's chips). */
export function quickPillClass(active: boolean): string {
  return cn(
    'inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 font-subhead text-sm font-semibold transition-colors',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber',
    active
      ? 'border-brand-black bg-brand-black text-white'
      : 'border-charcoal/30 bg-white text-brand-black hover:border-brand-black'
  )
}

const PANEL_WIDTH = 288

interface QuickMenuProps {
  /** The button's words. */
  label: string
  /** Something inside is picked: the button shows filled, with the count. */
  count?: number
  /** Plain-text style instead of a pill (the Sort button on the results line). */
  plain?: boolean
  /** Said before the label by a screen reader, not shown. */
  spokenPrefix?: string
  /** The accessible name of the panel. */
  panelLabel: string
  /** Gets `close` so a pick that should close the menu can. */
  children: (close: () => void) => ReactNode
  className?: string
}

/**
 * A button that opens a small panel under it (ticket 323): How You Get It,
 * Niche, Platform and Sort.
 *
 * The panel is `position: fixed`, so the Quick Bar's sideways scroll does not
 * clip it, and it stays in the DOM right after its button, so Tab order runs
 * button → panel → the next button. It closes on a tap outside, on Escape
 * (focus goes back to the button) and when the page scrolls or resizes, since
 * a fixed panel would otherwise float away from its button.
 */
export function QuickMenu({ label, count = 0, plain = false, spokenPrefix, panelLabel, children, className }: QuickMenuProps) {
  const panelId = useId()
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)
  const open = pos !== null

  const close = useCallback(() => setPos(null), [])

  function toggle() {
    if (open) return close()
    const r = buttonRef.current?.getBoundingClientRect()
    if (!r) return
    const left = Math.max(8, Math.min(r.left, window.innerWidth - PANEL_WIDTH - 8))
    setPos({ top: r.bottom + 6, left })
  }

  useEffect(() => {
    if (!open) return
    const inside = (t: EventTarget | null) =>
      t instanceof Node && (panelRef.current?.contains(t) || buttonRef.current?.contains(t))
    const onDown = (e: PointerEvent) => {
      if (!inside(e.target)) close()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        close()
        buttonRef.current?.focus()
      }
    }
    const onScroll = (e: Event) => {
      if (!(e.target instanceof Node && panelRef.current?.contains(e.target))) close()
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', close)
    }
  }, [open, close])

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={toggle}
        className={cn(
          plain
            ? 'inline-flex min-h-11 items-center gap-1 rounded-sm font-subhead text-sm font-semibold text-brand-black hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber'
            : quickPillClass(count > 0),
          className
        )}
      >
        {spokenPrefix && <span className="sr-only">{spokenPrefix}</span>}
        {label}
        {!plain && count > 0 && <span className="tabular-nums">({count})</span>}
        <ChevronDown
          className={cn('size-4 shrink-0 transition-transform motion-reduce:transition-none', open && 'rotate-180')}
          aria-hidden="true"
        />
      </button>
      <div
        ref={panelRef}
        id={panelId}
        role="group"
        aria-label={panelLabel}
        hidden={!open}
        style={pos ? { top: pos.top, left: pos.left, width: PANEL_WIDTH } : undefined}
        className="fixed z-40 max-h-[60vh] overflow-y-auto rounded-xl border border-charcoal/15 bg-white p-2 shadow-lg"
      >
        {open && children(close)}
      </div>
    </>
  )
}

/**
 * One row in a QuickMenu panel, 44px tall: a plain toggle button with
 * aria-pressed, the same pattern as the filter buttons in All Filters. The
 * box is drawn round for a pick-one list (Sort), square for pick-many.
 */
export function MenuOption({
  checked,
  onToggle,
  children,
  role = 'checkbox',
}: {
  checked: boolean
  onToggle: () => void
  children: ReactNode
  role?: 'checkbox' | 'radio'
}) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      onClick={onToggle}
      className={cn(
        'flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left font-subhead text-sm transition-colors',
        'focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-amber',
        checked ? 'bg-pale-lavender font-semibold text-brand-black' : 'text-brand-black hover:bg-pale-lavender'
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'inline-flex size-4 shrink-0 items-center justify-center border',
          role === 'radio' ? 'rounded-full' : 'rounded',
          checked ? 'border-brand-black bg-brand-black' : 'border-charcoal/50 bg-white'
        )}
      >
        {checked && <span className={cn('bg-white', role === 'radio' ? 'size-1.5 rounded-full' : 'size-2 rounded-[1px]')} />}
      </span>
      {children}
    </button>
  )
}
