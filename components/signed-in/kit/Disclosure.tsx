'use client'

import { useId, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'

import { FOCUS_RING } from '@/components/account/refresh/look'

/**
 * Ticket 417, build rule 30: "More Options" is a disclosure button with
 * aria-expanded, never a link or a bare heading. The whole row is the target.
 */
export function Disclosure({
  label = 'More Options',
  item,
  children,
  defaultOpen = false,
}: {
  label?: string
  /** What it opens, when the same words repeat on a page: "Mark Shipped, Order BQ-1". */
  item?: string
  children: ReactNode
  defaultOpen?: boolean
}) {
  const [open, setOpen] = useState(defaultOpen)
  const panel = useId()
  return (
    <div data-kit="disclosure" className="grid gap-3">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panel}
        onClick={() => setOpen((o) => !o)}
        className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-xl text-left font-subhead text-base font-semibold text-ink ${FOCUS_RING}`}
      >
        {item ? (
          <span>
            {label}
            <span className="sr-only">, {item}</span>
          </span>
        ) : (
          label
        )}
        <ChevronDown
          className={`size-4 shrink-0 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>
      <div id={panel} hidden={!open} className="grid gap-5">
        {children}
      </div>
    </div>
  )
}
