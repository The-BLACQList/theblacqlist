'use client'

import { useEffect, useId, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { ChevronDown } from 'lucide-react'
import { pageIdFromPath, pageInitials, type ShellPage } from '@/lib/account/shellNav'
import { rememberPage } from '@/lib/account/shownPage'
import { getPlanMeta, type PlanSlug } from '@/lib/stripe/plans'
import { cn } from '@/lib/utils'

function planName(tier: string | null): string {
  try {
    return getPlanMeta((tier ?? 'free') as PlanSlug).name
  } catch {
    return 'Free'
  }
}


/**
 * The owner's current page at the top of the menu (mockup A). Opening it lists
 * their other pages; picking one keeps you on the same tool for that page.
 */
export function PageSwitcher({ pages, selectedId }: { pages: ShellPage[]; selectedId: string }) {
  const pathname = usePathname()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const listId = useId()
  const wrapRef = useRef<HTMLDivElement>(null)
  const selected = pages.find((p) => p.id === selectedId) ?? pages[0]

  // Close on Esc and on a click outside.
  useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    function onClick(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onClick)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onClick)
    }
  }, [open])

  if (!selected) return null

  function choose(id: string) {
    setOpen(false)
    rememberPage(id)
    const current = pageIdFromPath(pathname)
    if (current) {
      router.push(pathname.replace(`/dashboard/pages/${current}`, `/dashboard/pages/${id}`))
    } else if (pathname === '/dashboard') {
      // Load the plain address, not a refresh: after a Share Your Page link the
      // router still holds ?share=<page>, even once the address bar has dropped
      // it, and that page would win over this choice.
      router.replace(pathname)
    } else {
      router.refresh()
    }
  }

  const others = pages.filter((p) => p.id !== selected.id)

  return (
    <div ref={wrapRef}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`${selected.name}, ${planName(selected.tier)} Plan. Switch Business Page`}
        data-testid="page-switcher"
        className="flex min-h-14 w-full items-center gap-3 rounded-lg border border-white/15 px-3 py-2 text-left text-white transition-colors hover:border-white/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
      >
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-md border border-gold/70 font-headline text-sm font-medium tracking-[0.08em] text-gold"
        >
          {pageInitials(selected.name)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-subhead text-[15px] font-semibold">
            {selected.name}
          </span>
          <span className="block font-subhead text-sm text-ink-soft">
            {planName(selected.tier)} Plan
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            'size-4.5 shrink-0 transition-transform motion-reduce:transition-none',
            open && 'rotate-180'
          )}
        />
      </button>

      {open && (
        <div
          id={listId}
          className="mt-2 flex flex-col gap-0.5 rounded-lg bg-off-white p-2 text-brand-black"
        >
          {others.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => choose(p.id)}
              className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-left font-subhead text-[15px] font-medium hover:bg-pale-lavender focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber"
            >
              <span className="min-w-0 flex-1 truncate">{p.name}</span>
              <span className="shrink-0 text-sm text-charcoal-soft">{planName(p.tier)}</span>
            </button>
          ))}
          <Link
            href="/dashboard/pages"
            onClick={() => setOpen(false)}
            className="flex min-h-11 items-center rounded-lg px-3 font-subhead text-[15px] font-semibold text-brand-black hover:bg-pale-lavender focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber"
          >
            All My Pages
          </Link>
          <Link
            href="/add-business"
            onClick={() => setOpen(false)}
            className="flex min-h-11 items-center rounded-lg px-3 font-subhead text-[15px] font-semibold text-amber hover:bg-pale-lavender focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber"
          >
            Add Another Page
          </Link>
        </div>
      )}
    </div>
  )
}
