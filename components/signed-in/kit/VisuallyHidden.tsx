import type { ReactNode } from 'react'

/**
 * Ticket 417, build rule 21 (U01): a visually hidden wrapper that is always a
 * div. A hidden table goes INSIDE it, never with sr-only on the table itself,
 * because a table keeps its width and made the Insights page scroll sideways.
 */
export function VisuallyHidden({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <div id={id} className="sr-only" data-kit="visually-hidden">
      {children}
    </div>
  )
}
