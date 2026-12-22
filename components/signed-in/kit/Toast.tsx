'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Undo2 } from 'lucide-react'

import { FOCUS_RING } from '@/components/account/refresh/look'

export interface ToastMessage {
  /** Changes for every new toast, so the timer starts again. */
  id: string
  /** "Approved Rock Steady Atlanta, $61.20. It moved to Approved." */
  message: ReactNode
  /** The Undo button's name, words first: "Undo Approval: Rock Steady Atlanta". */
  undoName?: string
  onUndo?: () => void
}

export const TOAST_SECONDS = 10

/** One tick of the countdown: paused, it holds; it never drops under 0. */
export function tickToast(remainingMs: number, elapsedMs: number, paused: boolean): number {
  return paused ? remainingMs : Math.max(0, remainingMs - elapsedMs)
}

/**
 * Ticket 417, F4 and DR-007 (founder, 2026-12-20, "a"): the Undo toast.
 *
 *   - The role="status" region is on the page from load, so the first message
 *     is announced. Only the message is announced; the seconds are not.
 *   - 10 seconds, paused while the toast is hovered or has focus.
 *   - Undo is a real button named for what it undoes.
 *   - Fixed to the bottom of the screen. `lift` raises it above a phone's
 *     decision bar.
 *   - The timer is never the only way back: decided items keep Move Back to
 *     Pending on their own page (428).
 */
export function ToastRegion({
  toast,
  onClose,
  seconds = TOAST_SECONDS,
  lift = false,
}: {
  toast: ToastMessage | null
  onClose: () => void
  seconds?: number
  lift?: boolean
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      data-kit="toast-region"
      className={`pointer-events-none fixed inset-x-0 z-50 flex justify-center px-4 ${
        lift ? 'bottom-[calc(5rem+env(safe-area-inset-bottom,0px))]' : 'bottom-[calc(1rem+env(safe-area-inset-bottom,0px))]'
      } md:bottom-6 lg:[main:has([data-sticky-bar])_&]:bottom-28`}
    >
      {/* Keyed, so each new toast starts its own 10 seconds, unpaused. */}
      {toast && <ToastCard key={toast.id} toast={toast} onClose={onClose} seconds={seconds} />}
    </div>
  )
}

function ToastCard({ toast, onClose, seconds }: { toast: ToastMessage; onClose: () => void; seconds: number }) {
  const [remaining, setRemaining] = useState(seconds * 1000)
  const [hover, setHover] = useState(false)
  const [focus, setFocus] = useState(false)
  const paused = hover || focus
  const pausedRef = useRef(paused)
  const closeRef = useRef(onClose)
  useEffect(() => {
    pausedRef.current = paused
    closeRef.current = onClose
  })

  useEffect(() => {
    let left = seconds * 1000
    let last = Date.now()
    const timer = setInterval(() => {
      const now = Date.now()
      left = tickToast(left, now - last, pausedRef.current)
      last = now
      setRemaining(left)
      if (left === 0) {
        clearInterval(timer)
        closeRef.current()
      }
    }, 250)
    return () => clearInterval(timer)
  }, [seconds])

  const left = Math.ceil(remaining / 1000)
  return (
    <div
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setFocus(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocus(false)
      }}
      className="pointer-events-auto flex w-full max-w-[640px] flex-wrap items-center gap-3 rounded-2xl bg-[#08080A] py-2 pl-5 pr-2 text-white shadow-[0_8px_24px_rgba(8,8,10,0.24)]"
    >
      <p className="min-w-0 flex-[1_1_220px] font-subhead text-base">{toast.message}</p>
      {toast.onUndo && (
        <button
          type="button"
          aria-label={toast.undoName}
          onClick={() => {
            toast.onUndo?.()
            onClose()
          }}
          className={`inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-5 font-subhead text-base font-semibold text-[#08080A] ${FOCUS_RING}`}
        >
          <Undo2 className="size-4 shrink-0" aria-hidden="true" />
          Undo
        </button>
      )}
      <span aria-hidden="true" className="pr-2 font-subhead text-[13px] font-semibold tabular-nums text-[#B5B5B7]">
        {paused ? 'Paused' : `${left}s`}
      </span>
    </div>
  )
}
