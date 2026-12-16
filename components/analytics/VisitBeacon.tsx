'use client'

// Ticket 373: one page_visit per page a visitor opens, with the tab's
// anonymous visit id (sessionStorage `blacq_sid`, gone when the tab closes).
// Lets us see where visitors drop off and gives the health canary a visitor
// count. No account, no IP, no query string: see lib/analytics/visitPath.ts and
// docs/blacqlist/compliance/visit-id-review.md. Skipped when the browser sends
// Global Privacy Control.

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'

import { track } from '@/lib/analytics/client'
import { ANALYTICS_EVENTS } from '@/lib/analytics/constants'
import { visitPath } from '@/lib/analytics/visitPath'

export function VisitBeacon() {
  const pathname = usePathname()
  useEffect(() => {
    if ((navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl) return
    const path = visitPath(pathname)
    if (!path) return
    track({ event_name: ANALYTICS_EVENTS.PAGE_VISIT, properties: { path } })
  }, [pathname])
  return null
}
