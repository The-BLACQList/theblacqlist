'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { Loader2 } from 'lucide-react'

/**
 * Founder walk 2026-12-18: Continue Setup showed no Loading screen. The seller
 * Loading screen (app/dashboard/loading.tsx) only shows once Next has fetched
 * the route's shell, so a tap made before the link's prefetch lands waits on
 * the server with nothing on screen. This answers the tap itself: a thin gold
 * bar at once, and a Loading pill if the page is still coming after 300 ms.
 * It clears when the address changes, or after 10 seconds as a safety net.
 *
 * Only plain same-site link taps count. A new tab, a download, a modifier key,
 * a link to this same page or a hash, and router.replace calls are left alone.
 */
export function NavPending() {
  const pathname = usePathname()
  const search = useSearchParams()
  const here = `${pathname}?${search.toString()}`

  const [pending, setPending] = useState<{ id: number; slow: boolean } | null>(null)
  // Arrived: clear during render, the React way to reset state on a prop change.
  const [seen, setSeen] = useState(here)
  if (seen !== here) {
    setSeen(here)
    if (pending) setPending(null)
  }

  const timers = useRef<number[]>([])
  useEffect(() => {
    let next = 0
    const clear = () => {
      timers.current.forEach((t) => window.clearTimeout(t))
      timers.current = []
    }
    function onClick(e: MouseEvent) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = e.target instanceof Element ? e.target.closest('a[href]') : null
      if (!(a instanceof HTMLAnchorElement)) return
      if ((a.target && a.target !== '_self') || a.hasAttribute('download')) return
      const to = new URL(a.href, window.location.href)
      if (to.origin !== window.location.origin) return
      if (to.pathname === window.location.pathname && to.search === window.location.search) return

      const id = ++next
      clear()
      setPending({ id, slow: false })
      timers.current.push(
        window.setTimeout(() => setPending((p) => (p?.id === id ? { id, slow: true } : p)), 300),
        window.setTimeout(() => setPending((p) => (p?.id === id ? null : p)), 10_000)
      )
    }
    // Capture phase: Next's Link cancels the click's default before it bubbles.
    document.addEventListener('click', onClick, true)
    return () => {
      document.removeEventListener('click', onClick, true)
      clear()
    }
  }, [])

  if (!pending) return null
  return (
    <div data-nav-pending className="pointer-events-none fixed inset-x-0 top-0 z-[100]">
      <div
        aria-hidden="true"
        className="h-[3px] w-full animate-pulse bg-amber-gold motion-reduce:animate-none"
      />
      {pending.slow && (
        <div className="mt-16 flex justify-center">
          <p
            role="status"
            className="inline-flex items-center gap-2 rounded-full bg-brand-black px-4 py-2 font-subhead text-sm font-semibold text-white shadow-lg"
          >
            <Loader2 className="size-4 animate-spin text-amber-gold motion-reduce:animate-none" aria-hidden="true" />
            Loading
          </p>
        </div>
      )}
    </div>
  )
}
