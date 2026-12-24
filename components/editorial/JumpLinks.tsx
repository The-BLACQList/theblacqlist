'use client'

import { ChevronDown } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'

import { cn } from '@/lib/utils'

export interface JumpLink {
  id: string
  label: string
}

const LINK =
  'flex min-h-[44px] items-center font-body text-base leading-snug text-amber underline underline-offset-[3px] hover:text-ink transition-colors'
const GRID = 'grid list-none md:grid-cols-2 md:gap-x-9 lg:grid-cols-[repeat(4,max-content)]'

function Links({ links, onPick }: { links: JumpLink[]; onPick?: () => void }) {
  return links.map((l) => (
    <li key={l.id}>
      <a href={`#${l.id}`} onClick={onPick} className={LINK}>
        {l.label}
      </a>
    </li>
  ))
}

/** One row that opens the list: the phone's fold, and the desktop's pinned bar. */
function Fold({
  title,
  links,
  open,
  setOpen,
  className,
  panelClassName,
}: {
  title: string
  links: JumpLink[]
  open: boolean
  setOpen: (open: boolean) => void
  className?: string
  panelClassName?: string
}) {
  const panel = useId()
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panel}
        onClick={() => setOpen(!open)}
        className={cn(
          'flex h-12 w-full items-center justify-between font-body text-[15px] text-charcoal',
          className
        )}
      >
        {title} · {links.length} Parts
        <ChevronDown
          aria-hidden="true"
          className={cn('size-5 transition-transform', open && 'rotate-180')}
        />
      </button>
      <ul id={panel} hidden={!open} className={cn(open && GRID, 'pb-3', panelClassName)}>
        <Links links={links} onPick={() => setOpen(false)} />
      </ul>
    </>
  )
}

/**
 * "In This Guide" (ticket 477). The list sits under the takeaways; on a phone
 * it is one row that opens. `PinnedJumpLinks` keeps it in reach on desktop.
 */
export function JumpLinks({ title, links }: { title: string; links: JumpLink[] }) {
  const [open, setOpen] = useState(false)
  return (
    <nav aria-label={title} data-jump-links="" className="mt-2 md:mt-5">
      <div className="border-b border-hairline md:hidden">
        <Fold title={title} links={links} open={open} setOpen={setOpen} />
      </div>
      <div className="hidden md:block">
        <p className="font-body text-[13px] font-semibold uppercase leading-[1.4] tracking-[.08em] text-ink">
          {title}
        </p>
        <ul className={cn(GRID, 'mt-3')}>
          <Links links={links} />
        </ul>
      </div>
    </nav>
  )
}

/**
 * Desktop only: the same links in a slim bar under the site header, once the
 * list above has scrolled away. It takes no height, so nothing moves when it
 * shows, and it leaves with the article.
 */
export function PinnedJumpLinks({ title, links }: { title: string; links: JumpLink[] }) {
  const bar = useRef<HTMLElement>(null)
  const [shown, setShown] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const list = document.querySelector('[data-jump-links]')
    if (!list) return
    // The box runs on far below the screen, so "not in it" only ever means the
    // list went off the top. Without that, a jump from deep in the page back to
    // the top never crosses the edge and the bar stays over the first heading.
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return
        setShown(!entry.isIntersecting)
        if (entry.isIntersecting) setOpen(false)
      },
      { rootMargin: '-64px 0px 100000px 0px' }
    )
    seen.observe(list)
    return () => seen.disconnect()
  }, [])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      bar.current?.querySelector('button')?.focus()
    }
    const onDown = (e: PointerEvent) => {
      if (!bar.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [open])

  return (
    <div className="sticky top-16 z-40 hidden h-0 lg:block">
      <nav
        ref={bar}
        aria-label={`${title}, Pinned`}
        className={cn(
          'absolute inset-x-0 top-0 border-b border-hairline bg-white transition-opacity duration-150',
          shown ? 'opacity-100' : 'invisible opacity-0'
        )}
      >
        <div className="mx-auto w-[calc(100%-24px)] max-w-[1040px] px-16">
          <Fold title={title} links={links} open={open} setOpen={setOpen} />
        </div>
      </nav>
    </div>
  )
}
