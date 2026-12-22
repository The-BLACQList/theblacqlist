'use client'

import { useRef, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'

import { slideBy, useScrollEnds } from '@/components/discovery/useScrollEnds'
import { cn } from '@/lib/utils'

const arrow =
  'absolute top-1/2 z-20 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full border border-[#85838A] bg-white text-brand-black hover:bg-[#F4F4F7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ground'

interface RowScrollerProps {
  /** The row's heading, for the arrows' names. */
  heading: string
  /** Three places fill three columns, so the row has no gap at its end. */
  columns: 3 | 4
  children: ReactNode
}

/**
 * A Discover row's cards (ticket 443): a sideways line with the next card
 * peeking in, and a plain grid once four fit. Between the two, back and next
 * arrows for a mouse, each hidden when there is nowhere to go.
 */
export function RowScroller({ heading, columns, children }: RowScrollerProps) {
  const list = useRef<HTMLUListElement>(null)
  const can = useScrollEnds(list)

  const move = (direction: 1 | -1) => {
    const el = list.current
    const card = el?.firstElementChild as HTMLElement | null
    if (!el || !card) return
    const step = Math.max(1, Math.floor(el.clientWidth / card.offsetWidth)) * card.offsetWidth
    slideBy(el, direction * step)
  }

  return (
    <div className="relative">
      <ul
        ref={list}
        role="list"
        className={cn(
          'relative -mx-4 flex snap-x snap-proximity scroll-px-4 gap-3 overflow-x-auto overscroll-x-contain px-4 [scrollbar-width:none] md:-mx-6 md:scroll-px-6 md:px-6 lg:-mx-8 lg:scroll-px-8 lg:px-8 xl:mx-0 xl:grid xl:gap-4 xl:overflow-visible xl:px-0 [&::-webkit-scrollbar]:hidden',
          columns === 3 ? 'xl:grid-cols-3' : 'xl:grid-cols-4'
        )}
      >
        {children}
      </ul>
      <button
        type="button"
        onClick={() => move(-1)}
        aria-label={`Back in ${heading}`}
        className={cn(arrow, 'left-0', can.back && 'md:max-xl:flex')}
      >
        <ArrowLeft className="size-5" aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={() => move(1)}
        aria-label={`Next in ${heading}`}
        className={cn(arrow, 'right-0', can.next && 'md:max-xl:flex')}
      >
        <ArrowRight className="size-5" aria-hidden="true" />
      </button>
    </div>
  )
}
