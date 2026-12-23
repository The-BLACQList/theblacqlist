'use client'

import { useId } from 'react'
import { AlertTriangle, Loader2 } from 'lucide-react'
import { FindACreative, type CreativeArea } from '@/components/dashboard/FindACreative'

/**
 * A photo, logo or video that may not look its best (ticket 311). Founder
 * pick: warn, still allow, so the owner can upload it anyway or choose
 * another. Laid out like AiPurposeQuestion in MediaGrid.
 */
export function QualityWarning({
  title,
  children,
  busy = false,
  creativeArea,
  onAnyway,
  onAnother,
  anywayLabel = 'Upload Anyway',
}: {
  title: string
  children: React.ReactNode
  busy?: boolean
  /** Keeps the Find a Creative links local (ticket 312). */
  creativeArea?: CreativeArea
  onAnyway: () => void
  onAnother: () => void
  anywayLabel?: string
}) {
  const id = useId()
  return (
    <div
      role="alertdialog"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-body`}
      className="border space-y-2 rounded-xl border-[#85838A] bg-white p-4"
      data-quality-warning=""
    >
      <p
        id={`${id}-title`}
        className="flex items-center gap-1.5 font-subhead font-semibold text-brand-black text-base"
      >
        <AlertTriangle className="size-4 shrink-0 text-ink" aria-hidden="true" />
        {title}
      </p>
      <div id={`${id}-body`} className="space-y-2 font-body text-sm text-charcoal">
        {children}
      </div>
      <FindACreative {...creativeArea} />
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onAnyway}
          disabled={busy}
          className="inline-flex items-center gap-1.5 font-subhead disabled:opacity-50 transition-colors h-11 rounded-full px-5 text-base bg-ground font-semibold text-white hover:bg-ink"
        >
          {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          {anywayLabel}
        </button>
        <button
          type="button"
          onClick={onAnother}
          disabled={busy}
          className="border bg-white font-subhead font-semibold hover:bg-charcoal/5 disabled:opacity-50 transition-colors h-11 rounded-full px-5 text-base border-[#85838A] text-ink"
        >
          Choose Another
        </button>
      </div>
    </div>
  )
}
