import { PILL_RADIUS } from '@/components/account/refresh/look'

/** "5 of 8 Done" */
export function progressWords(done: number, total: number): string {
  return `${done} of ${total} Done`
}

/**
 * Ticket 408, DR-010: the one progress bar on round 3 account pages (O1, Your
 * Page). Ink #08080A on a #DDDCE2 track with a 1px #8A8890 inset outline, so
 * the track reads at 3:1 on white and on #F4F4F7. Never gold on light. The
 * value is always in words beside it, and announced the same way.
 */
export function ProgressBar({
  done,
  total,
  label,
  showWords = true,
  className = '',
}: {
  done: number
  total: number
  /** What is being finished, e.g. "Your Page". Names the bar for screen readers. */
  label: string
  showWords?: boolean
  className?: string
}) {
  const max = Math.max(1, Math.round(total))
  const now = Math.min(max, Math.max(0, Math.round(done)))
  const words = progressWords(now, max)
  const pct = Math.round((now / max) * 100)
  return (
    <div className={`grid gap-1.5 ${className}`.trim()}>
      {showWords && (
        <p className="font-subhead text-[13px] font-semibold text-ink" aria-hidden="true">
          {label} · {words}
        </p>
      )}
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={now}
        aria-valuetext={words}
        className={`h-2 w-full overflow-hidden ${PILL_RADIUS} bg-[#DDDCE2] shadow-[inset_0_0_0_1px_#8A8890]`}
      >
        <div className={`h-full ${PILL_RADIUS} bg-ground`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}
