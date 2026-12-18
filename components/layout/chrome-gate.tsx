'use client'

import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'

// Routes that render full-bleed, WITHOUT the public header/footer chrome.
// The coming-soon gate is standalone so its page never exposes product nav.
// Packing slips (and /packing-slip/batch) print with only the slip on the page.
// Prefix matching stops at a path segment, like lib/tour/routes.ts.
const BARE_EXACT = ['/coming-soon']
const BARE_PREFIXES = ['/packing-slip']

export function isBareRoute(pathname: string): boolean {
  return (
    BARE_EXACT.includes(pathname) ||
    BARE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
  )
}

interface ChromeGateProps {
  header: ReactNode
  footer: ReactNode
  children: ReactNode
}

/**
 * Renders the public header/footer around the page — except on "bare" routes
 * (the coming-soon gate), which render standalone. `header`/`footer` are passed
 * in as already-rendered server components, so they stay in the server tree.
 */
export function ChromeGate({ header, footer, children }: ChromeGateProps) {
  const pathname = usePathname()
  const isBare = isBareRoute(pathname)

  if (isBare) {
    return (
      <main id="main-content" className="flex-1">
        {children}
      </main>
    )
  }

  return (
    <>
      {header}
      {/* pt offsets the fixed header: 56px mobile / 64px desktop */}
      <main id="main-content" className="flex-1 pt-14 md:pt-16">
        {children}
      </main>
      {footer}
    </>
  )
}
