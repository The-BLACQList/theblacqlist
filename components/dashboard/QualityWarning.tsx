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
      className="rounded-lg border border-amber-gold/40 bg-amber-gold/10 px-3 py-3 space-y-2 look-new:rounded-xl look-new:border-[#85838A] look-new:bg-white look-new:p-4"
      data-quality-warning=""
    >
      <p
        id={`${id}-title`}
        className="flex items-center gap-1.5 font-subhead text-sm font-semibold text-brand-black look-new:text-base"
      >
        <AlertTriangle className="size-4 shrink-0 text-amber look-new:text-ink" aria-hidden="true" />
        {title}
      </p>
      <div id={`${id}-body`} className="space-y-2 font-body text-xs text-charcoal-soft look-new:text-sm look-new:text-charcoal">
        {children}
      </div>
      <FindACreative {...creativeArea} />
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onAnyway}
          disabled={busy}
          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-amber-gold text-brand-black font-subhead font-bold text-sm hover:bg-light-gold disabled:opacity-50 transition-colors look-new:h-11 look-new:rounded-full look-new:px-5 look-new:text-base look-new:bg-ground look-new:font-semibold look-new:text-white look-new:hover:bg-ink"
        >
          {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          {anywayLabel}
        </button>
        <button
          type="button"
          onClick={onAnother}
          disabled={busy}
          className="h-9 px-3 rounded-lg border border-charcoal/20 bg-white font-subhead font-semibold text-sm text-charcoal hover:bg-charcoal/5 disabled:opacity-50 transition-colors look-new:h-11 look-new:rounded-full look-new:px-5 look-new:text-base look-new:border-[#85838A] look-new:text-ink"
        >
          Choose Another
        </button>
      </div>
    </div>
  )
}
