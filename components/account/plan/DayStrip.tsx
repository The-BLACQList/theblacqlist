import type { StripModel } from '@/lib/account/dayStrip'

/**
 * Ticket 414 round 4 (founder 12-21: S-A Hour Ruler + Key). The words come
 * first and stay outside the picture; the picture is one sentence to a screen
 * reader; the numbered key under it is a real list. Busy is flat grey with its
 * word under the block, never inside it (Creative, 12-21).
 */
export function DayStrip({ strip }: { strip: StripModel }) {
  const stopAt = stopPlaces(strip.blocks)
  return (
    <div className="grid gap-2" data-testid="plan-strip">
      <div className="grid gap-0.5">
        <p className="font-subhead text-[15px] font-semibold text-ink" data-testid="plan-summary">
          {strip.summary}
        </p>
        {strip.detail && (
          <p className="font-subhead text-sm text-charcoal" data-testid="plan-summary-detail">
            {strip.detail}
          </p>
        )}
      </div>

      <figure role="img" aria-label={strip.img} className="m-0 grid gap-1" data-testid="plan-strip-img">
        {/* Hour ticks over the bar. */}
        <div className="relative h-4" aria-hidden="true">
          {strip.ticks.map((t) => (
            <span
              key={t.left}
              className="absolute top-0 whitespace-nowrap font-subhead text-[13px] leading-none tabular-nums text-charcoal"
              style={{
                left: `${t.left}%`,
                transform: t.align === 'start' ? 'none' : t.align === 'end' ? 'translateX(-100%)' : 'translateX(-50%)',
              }}
            >
              {t.label}
            </span>
          ))}
        </div>
        <div className="relative" style={{ paddingBottom: strip.busyWords.length ? 18 : 0 }} aria-hidden="true">
          <div className="relative h-9 rounded-lg border border-[#85838A] bg-white">
            {strip.ticks.map((t) => (
              <span key={t.left} className="absolute inset-y-0 w-px bg-[#E7E6EB]" style={{ left: `${t.left}%` }} />
            ))}
            {strip.blocks.map((b, i) =>
              b.kind === 'drive' ? (
                <span key={i} className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-[#85838A]" style={{ left: `${b.left}%`, width: `${b.width}%` }} />
              ) : b.kind === 'busy' ? (
                <span key={i} className="absolute inset-y-0 bg-[#DDDCE2]" style={{ left: `${b.left}%`, width: `${b.width}%` }} />
              ) : (
                <span
                  key={i}
                  className="absolute bottom-[3px] top-[3px] z-[1] grid min-w-5 place-items-center overflow-hidden rounded-[5px] bg-[#1D1C1D] font-subhead text-[13px] font-semibold leading-none text-white"
                  // A short stay still fits its number (Creative r5 S5); the block sits over the leg line.
                  style={{ left: stopAt.get(i), width: `${b.width}%` }}
                  data-testid="plan-strip-stop"
                >
                  {b.n}
                </span>
              )
            )}
          </div>
          {strip.busyWords.map((left, i) => (
            <span
              key={i}
              className="absolute bottom-0 -translate-x-1/2 font-subhead text-[13px] font-semibold leading-none text-ink"
              style={{ left: `${left}%` }}
              data-testid="plan-strip-busy"
            >
              Busy
            </span>
          ))}
        </div>
      </figure>

      <ol className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1.5 p-0" aria-label="Stops in Order" data-testid="plan-strip-key">
        {strip.key.map((k) => (
          <li key={k.n} className="flex items-center gap-1.5 font-subhead text-sm text-ink">
            <span
              aria-hidden="true"
              className="grid size-5 shrink-0 place-items-center rounded-full bg-[#1D1C1D] text-xs font-semibold leading-none text-white"
            >
              {k.n}
            </span>
            <span className="sr-only">Stop {k.n}: </span>
            <span className="font-semibold">{k.purpose}</span>
            <span className="tabular-nums text-charcoal">{k.time}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

/** The gap kept between two stop blocks, so a short stay at its 20px minimum never touches the next (Creative r5 re-walk). */
const STOP_GAP = '2px'
const STOP_MIN = '20px'

/**
 * Each stop block's CSS left: where its time says, or just past the stop before
 * when that one grew to its 20px minimum and would otherwise touch it.
 */
export function stopPlaces(blocks: StripModel['blocks']): Map<number, string> {
  const at = new Map<number, string>()
  let end: string | null = null
  blocks.forEach((b, i) => {
    if (b.kind !== 'stop') return
    const left: string = end ? `max(${b.left}%, calc(${end} + ${STOP_GAP}))` : `${b.left}%`
    at.set(i, left)
    end = `${left} + max(${b.width}%, ${STOP_MIN})`
  })
  return at
}
