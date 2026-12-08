'use client'

// Lets another part of the page open the Report a Problem dialog (ticket 336).
// The Collective hides the floating pill on a computer and offers the report
// in its More sheet instead. The pill registers its opener while it is mounted
// (signed in, not a hidden route), so the More item shows exactly when the
// pill would have.

import { useSyncExternalStore } from 'react'

/** Opens the dialog. `returnTo` gets focus back when it closes. */
export type ReportOpener = (returnTo: HTMLElement | null) => void

let opener: ReportOpener | null = null
const listeners = new Set<() => void>()

export function setReportOpener(next: ReportOpener | null): void {
  opener = next
  listeners.forEach((l) => l())
}

function subscribe(l: () => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** The opener while the report button is mounted, else null. */
export function useReportOpener(): ReportOpener | null {
  return useSyncExternalStore(
    subscribe,
    () => opener,
    () => null
  )
}
