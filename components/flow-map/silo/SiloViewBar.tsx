import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import {
  SAMPLE_BADGE,
  SAMPLE_NOTE,
  type CollectiveView,
} from '@/lib/spend/collective-demo'

const VIEWS = [
  ['demo', 'Demo'],
  ['live', 'Live'],
] as const

/**
 * The full-screen phone's one-line top (ticket 498): Demo or Live and what is
 * counted. A tap opens the switch and the rest of the figures. Demo always
 * says it is sample data.
 */
export function ViewBar({
  view,
  onView,
  links,
  figures,
}: {
  view: CollectiveView
  onView: (next: CollectiveView) => void
  links: number
  /** Spent and receipts, or why they wait. */
  figures: string
}) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const pill = useRef<HTMLButtonElement>(null)
  const demo = view === 'demo'
  const linkWords = `${links.toLocaleString('en-US')} ${links === 1 ? 'Link' : 'Links'}`

  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside, true)
    return () => document.removeEventListener('pointerdown', outside, true)
  }, [open])

  function close() {
    setOpen(false)
    pill.current?.focus()
  }

  // Escape closes this first, not the string or the full screen behind it.
  function onKeyDown(e: KeyboardEvent) {
    if (!open || e.key !== 'Escape') return
    e.stopPropagation()
    close()
  }

  return (
    <div className="ps-bar" ref={root} onKeyDown={onKeyDown}>
      <button
        ref={pill}
        type="button"
        className="ps-pill"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span>
          <b>{demo ? 'Demo' : 'Live'}</b> · {demo ? SAMPLE_BADGE : linkWords}
        </span>
        <svg viewBox="0 0 12 12" aria-hidden="true">
          <path d="M2.5 4.5 6 8l3.5-3.5" />
        </svg>
      </button>
      {open && (
        <div className="ps-views">
          <div role="group" aria-label="Map data">
            {VIEWS.map(([key, name]) => (
              <button
                key={key}
                type="button"
                aria-pressed={view === key}
                onClick={() => {
                  close()
                  if (key !== view) onView(key)
                }}
              >
                {name}
              </button>
            ))}
          </div>
          {demo && <p>{SAMPLE_NOTE}</p>}
          <p>
            {figures} {linkWords}.
          </p>
        </div>
      )}
    </div>
  )
}
