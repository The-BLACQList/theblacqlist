'use client'

import { useState } from 'react'
import { useReportOpener } from '@/lib/feedback/reportBridge'

/**
 * Report a Problem in the site menu (ticket 437). Discover and the map hide
 * the floating report pill, because it covered the cards, so on those pages
 * the menu holds it. Everywhere else the pill is there and this draws nothing.
 * It is mounted when the menu opens, so it reads the page it opened on.
 */
export function ReportMenuItem({
  className,
  onReport,
}: {
  className: string
  /** Closes the menu, then opens the report. */
  onReport: (open: (returnTo: HTMLElement | null) => void) => void
}) {
  const openReport = useReportOpener()
  const [pillHidden] = useState(
    () => typeof document !== 'undefined' && !!document.querySelector("[data-discover='new']")
  )
  if (!openReport || !pillHidden) return null
  return (
    <li>
      <button type="button" onClick={() => onReport(openReport)} className={className}>
        Report a Problem
      </button>
    </li>
  )
}
