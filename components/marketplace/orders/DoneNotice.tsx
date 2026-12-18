'use client'

import { useEffect, useRef } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { CheckCircle2, X } from 'lucide-react'

import { ORDER_DONE, ORDER_DONE_PARAM, isOrderDone } from '@/lib/marketplace/orders/done'

/**
 * The notice an order form leaves behind (vetting piece 4). PartForm adds
 * ?done=shipped (or date, canceled, delivered) once its action worked; this
 * shows the matching words at the top of the order and scrolls them into view.
 */
export function DoneNotice() {
  const params = useSearchParams()
  const pathname = usePathname()
  const router = useRouter()
  const ref = useRef<HTMLDivElement>(null)
  const done = params.get(ORDER_DONE_PARAM)

  useEffect(() => {
    if (!isOrderDone(done) || !ref.current) return
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ref.current.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' })
  }, [done])

  if (!isOrderDone(done)) return null

  const dismiss = () => {
    const next = new URLSearchParams(params.toString())
    next.delete(ORDER_DONE_PARAM)
    const qs = next.toString()
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
  }

  return (
    <div
      ref={ref}
      role="status"
      className="flex scroll-mt-24 items-start gap-3 rounded-xl border border-amber-gold bg-amber-50 p-4"
      data-testid="order-done-notice"
    >
      <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-brand-black" aria-hidden="true" />
      <p className="flex-1 font-body text-sm font-semibold text-brand-black">{ORDER_DONE[done]}</p>
      <button
        type="button"
        onClick={dismiss}
        className="-m-2 inline-flex size-9 items-center justify-center rounded-full text-charcoal hover:text-brand-black"
        aria-label="Dismiss"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  )
}
