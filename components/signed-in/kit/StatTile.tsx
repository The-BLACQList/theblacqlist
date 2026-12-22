import type { ReactNode } from 'react'
import { ArrowDown, ArrowUp } from 'lucide-react'

export interface Stat {
  /** Says what it counts (rule 38): "Taps on Your Page", "Saves · All Time". */
  label: string
  value: number | string
  /** The period or source, e.g. "Last 30 Days". */
  sub?: ReactNode
  /**
   * In ink with an arrow, never a status hue (rule 9): "12% More". "same" has
   * no arrow. With a label, screen readers hear the label in place of the text.
   */
  delta?: { dir: 'up' | 'down' | 'same'; text: string; label?: string }
}

/**
 * Build rule 40: in Empty, drop the tiles that would show 0. Where a zero must
 * show, it is set in ink like any other number.
 */
export function visibleStats(stats: Stat[], { empty }: { empty: boolean }): Stat[] {
  return empty ? stats.filter((s) => s.value !== 0 && s.value !== '0') : stats
}

/** Ticket 417: one number tile (Insights, Overview, Spending). New look only. */
export function StatTile({ label, value, sub, delta }: Stat) {
  const Arrow = delta?.dir === 'down' ? ArrowDown : ArrowUp
  return (
    <div data-kit="stat-tile" className="flex flex-col gap-1 rounded-2xl border border-[#E7E6EB] bg-white p-4 md:p-5">
      <p className="font-subhead text-sm text-charcoal">{label}</p>
      <p className="font-headline text-[30px] font-medium leading-[1.05] text-ink tabular-nums md:text-[36px]">
        {typeof value === 'number' ? value.toLocaleString('en-US') : value}
      </p>
      {delta && (
        <p className="inline-flex items-center gap-1 font-subhead text-sm font-semibold text-ink">
          {delta.dir !== 'same' && (
            <Arrow className="size-3.5 shrink-0" strokeWidth={2.25} aria-hidden="true" />
          )}
          {delta.label ? (
            <>
              <span aria-hidden="true">{delta.text}</span>
              <span className="sr-only">{delta.label}</span>
            </>
          ) : (
            delta.text
          )}
        </p>
      )}
      {sub && <p className="font-subhead text-[13px] text-charcoal">{sub}</p>}
    </div>
  )
}

/** Tiles in a row that wraps: four across on desktop, two on a phone. */
export function StatGrid({ stats, empty = false }: { stats: Stat[]; empty?: boolean }) {
  const shown = visibleStats(stats, { empty })
  if (!shown.length) return null
  return (
    <div data-kit="stat-grid" className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
      {shown.map((s) => (
        <StatTile key={s.label} {...s} />
      ))}
    </div>
  )
}
