'use client'

import { useEffect, useState, type RefObject } from 'react'

/** Whether a sideways line has anywhere to go, back or next, kept up to date as it scrolls and resizes. */
export function useScrollEnds(list: RefObject<HTMLElement | null>): { back: boolean; next: boolean } {
  const [can, setCan] = useState({ back: false, next: false })

  useEffect(() => {
    const el = list.current
    if (!el) return
    const measure = () => {
      const back = el.scrollLeft > 4
      const next = el.scrollLeft + el.clientWidth < el.scrollWidth - 4
      setCan((was) => (was.back === back && was.next === next ? was : { back, next }))
    }
    measure()
    const sizes = new ResizeObserver(measure)
    sizes.observe(el)
    el.addEventListener('scroll', measure, { passive: true })
    return () => {
      sizes.disconnect()
      el.removeEventListener('scroll', measure)
    }
  }, [list])

  return can
}

/** Slides a line by `px`, or jumps for someone who asked for less motion. */
export function slideBy(el: HTMLElement, px: number) {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  el.scrollBy({ left: px, behavior: reduce ? 'auto' : 'smooth' })
}
