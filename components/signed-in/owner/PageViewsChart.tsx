import { VisuallyHidden } from '@/components/signed-in/kit/VisuallyHidden'

export interface ChartPoint {
  key: string
  /** Names the weekday for a day: "Saturday, Nov 21" (rule 22). */
  title: string
  /** Axis label: "Nov 21". */
  short: string
  value: number
  /** Drawn in ink: the busiest weekday's bars. */
  mark?: boolean
}

const PAGE_VIEW_WORDS = {
  step: 'Day',
  value: 'Page Views',
  when: 'on',
  none: 'No page views in this period yet.',
}

const W = 300
const H = 100

/** A round top for the axis: 2, 4, 6… under 20, then steps of 20. */
export function axisTop(max: number): number {
  if (max > 20) return Math.ceil(max / 20) * 20
  return Math.max(2, Math.ceil(max / 2) * 2)
}

/**
 * Ticket 424, build rule 22 (S01, T01): a bar chart whose axis text is HTML at
 * 13px, never SVG text that shrinks with the box, and whose values sit in a
 * hidden table inside a hidden div (rule 21), so the page never scrolls
 * sideways. Bars are Edge grey; marked bars are Ink. No status hue (rule 9).
 */
export function PageViewsChart({
  points,
  caption,
  markNote,
  words = PAGE_VIEW_WORDS,
}: {
  points: ChartPoint[]
  /** The hidden table's caption: "Page Views per Day, Nov 22 to Dec 21". */
  caption: string
  /** "Saturdays are the dark bars." Shown only when some bars are marked. */
  markNote?: string | null
  /** What a bar is and what it counts, for the admin's weekly charts (427). */
  words?: { step: string; value: string; when: string; none: string }
}) {
  const max = points.reduce((m, p) => Math.max(m, p.value), 0)
  if (points.length === 0 || max === 0) {
    return <p className="font-body text-base text-charcoal">{words.none}</p>
  }
  const top = axisTop(max)
  const bw = W / points.length
  const gap = Math.min(1.2, bw * 0.2)
  const hi = points.find((p) => p.value === max)!
  const min = points.reduce((m, p) => Math.min(m, p.value), Infinity)
  const lo = points.find((p) => p.value === min)!
  const mid = points[Math.floor((points.length - 1) / 2)]!
  const marked = points.some((p) => p.mark)
  return (
    <div className="grid gap-3" data-testid="page-views-chart">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
        <div
          aria-hidden="true"
          className="flex h-40 flex-col justify-between text-right font-subhead text-[13px] leading-none text-charcoal tabular-nums md:h-52"
        >
          <span>{top}</span>
          <span>{top / 2}</span>
          <span>0</span>
        </div>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          aria-hidden="true"
          className="block h-40 w-full md:h-52"
        >
          {[0, 0.5, 1].map((f) => (
            <line
              key={f}
              x1={0}
              x2={W}
              y1={H * f}
              y2={H * f}
              stroke="#E7E6EB"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {points.map((p, i) => {
            const h = (p.value / top) * H
            return (
              <rect
                key={p.key}
                x={i * bw + gap / 2}
                y={H - h}
                width={Math.max(bw - gap, 0.5)}
                height={h}
                fill={p.mark ? '#1D1C1D' : '#85838A'}
              />
            )
          })}
        </svg>
        <span aria-hidden="true" />
        <div
          aria-hidden="true"
          className="mt-2 flex justify-between gap-2 font-subhead text-[13px] text-charcoal"
        >
          <span>{points[0]!.short}</span>
          {points.length > 2 && <span>{mid.short}</span>}
          {points.length > 1 && <span>{points[points.length - 1]!.short}</span>}
        </div>
      </div>
      <p className="font-body text-base text-charcoal">
        Highest: {hi.value.toLocaleString('en-US')} {words.when} {hi.short}. Lowest:{' '}
        {lo.value.toLocaleString('en-US')} {words.when} {lo.short}.
        {marked && markNote ? ` ${markNote}` : ''}
      </p>
      <VisuallyHidden>
        <table>
          <caption>{caption}</caption>
          <thead>
            <tr>
              <th scope="col">{words.step}</th>
              <th scope="col">{words.value}</th>
            </tr>
          </thead>
          <tbody>
            {points.map((p) => (
              <tr key={p.key}>
                <th scope="row">{p.title}</th>
                <td>{p.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </VisuallyHidden>
    </div>
  )
}
