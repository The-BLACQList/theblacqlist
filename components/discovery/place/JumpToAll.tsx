'use client'

import { ArrowDown } from 'lucide-react'

import { ALL_BUSINESSES_ID } from '@/lib/discover/place'

/** Jumps past the rows to the list's heading and moves focus there (ticket 441). */
export function JumpToAll() {
  return (
    <a
      href={`#${ALL_BUSINESSES_ID}`}
      onClick={(event) => {
        const heading = document.getElementById(ALL_BUSINESSES_ID)
        // Still loading: let the address do it.
        if (!heading || event.metaKey || event.ctrlKey || event.shiftKey) return
        event.preventDefault()
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        heading.focus({ preventScroll: true })
        heading.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
      }}
      className="ml-auto inline-flex min-h-11 items-center gap-1 whitespace-nowrap rounded-sm font-subhead text-sm font-semibold text-brand-black hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
    >
      All Businesses
      <ArrowDown className="size-4" aria-hidden="true" />
    </a>
  )
}
