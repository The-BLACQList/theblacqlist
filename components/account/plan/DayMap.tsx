import type { Busy, TimedStop } from '@/lib/account/dayPlanner'
import type { PlanFrom } from '@/lib/account/dayPlanData'
import type { LatLng } from '@/lib/map/distance'

// Ticket 414 round 4 (founder 12-20, V5 C): the day on a map, beside the list
// on a computer and behind a button on a phone. A picture, not a map to use
// (Creative B5): nothing on it takes focus or a tap; the stop cards and the
// route links do that. Sand ground and ink teardrop pins (ticket 266), with
// the stop numbers the list and the strip use (B1). Straight lines between
// stops; a stretch that crosses Busy is dashed, as the route splits there (S4).

/** SAND.ground in components/map/mapStyle.ts; not imported, so the basemap styles stay off this page. */
const GROUND = '#efe5d3'

/** The ticket 266 teardrop (PIN_PATH in components/map/photoPin.ts), tip at (22, 54). */
const PIN_PATH = 'M22 53C17 45 2 34 2 21a20 20 0 0 1 40 0c0 13-15 24-20 32z'

const W = 360
const H = 300
const PAD = 40
/** The pin is drawn at this size; its tip is the place. */
const PIN = 0.62

export interface Point {
  x: number
  y: number
}

/** Fit every point into the box, keeping the ground's shape (east-west shrinks with latitude). */
function project(points: readonly LatLng[]): (p: LatLng) => Point {
  const lat0 = points.reduce((n, p) => n + p.lat, 0) / points.length
  const k = Math.cos((lat0 * Math.PI) / 180)
  const xs = points.map((p) => p.lng * k)
  const ys = points.map((p) => -p.lat)
  // At least about half a mile across, so one or two close stops don't fill the box.
  const MIN = 0.008
  const spanX = Math.max(Math.max(...xs) - Math.min(...xs), MIN)
  const spanY = Math.max(Math.max(...ys) - Math.min(...ys), MIN)
  const scale = Math.min((W - PAD * 2) / spanX, (H - PAD * 2 - 20) / spanY)
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2
  const cy = (Math.max(...ys) + Math.min(...ys)) / 2
  return (p) => ({ x: W / 2 + (p.lng * k - cx) * scale, y: H / 2 + 10 + (-p.lat - cy) * scale })
}

/** Pins closer than this (box units) would hide one another's numbers. */
const CLEAR = 24

/**
 * Where each pin is drawn. A stop next door to an earlier one would sit right
 * under it, so its number is lost (walk 12-21: stop 4 under stop 3). Such a pin
 * steps sideways, right then left, until it's clear; lines go to where it's drawn.
 */
export function spreadPins(points: readonly Point[]): Point[] {
  const out: Point[] = []
  for (const p of points) {
    let q = p
    for (let k = 1; out.some((r) => Math.hypot(r.x - q.x, r.y - q.y) < CLEAR) && k <= 12; k++) {
      const step = Math.ceil(k / 2) * CLEAR * (k % 2 ? 1 : -1)
      q = { x: Math.min(W - 14, Math.max(14, p.x + step)), y: p.y }
    }
    out.push(q)
  }
  return out
}

const pointOf = (t: TimedStop): LatLng | null =>
  typeof t.place.lat === 'number' && typeof t.place.lng === 'number' ? { lat: t.place.lat, lng: t.place.lng } : null

/** The map's one sentence: what it shows, in words. */
export function mapSentence(count: number, pinned: number, from: PlanFrom, origin: boolean): string {
  const start = origin ? (from === 'here' ? ', starting from your location' : ', starting from your area') : ''
  const missing = count - pinned
  return (
    `Map of your day: ${pinned === count ? `all ${count}` : `${pinned} of ${count}`} ${count === 1 ? 'stop' : 'stops'}, numbered in order${start}.` +
    (missing > 0 ? ` ${missing} ${missing === 1 ? 'stop has' : 'stops have'} no map pin.` : '')
  )
}

export function DayMap({
  timed,
  busy,
  origin,
  from,
}: {
  timed: readonly TimedStop[]
  busy: readonly Busy[]
  origin: LatLng | null
  from: PlanFrom
}) {
  const stops = timed.map((t, i) => ({ n: i + 1, t, at: pointOf(t) }))
  const pinned = stops.filter((s): s is typeof s & { at: LatLng } => !!s.at)
  const start = origin && pinned.length ? origin : null
  const sentence = mapSentence(timed.length, pinned.length, from, !!start)

  if (pinned.length === 0) {
    return (
      <p className="font-subhead text-sm text-charcoal" data-testid="plan-map-empty">
        None of these stops has a map pin yet.
      </p>
    )
  }

  const xy = project([...pinned.map((s) => s.at), ...(start ? [start] : [])])
  // Busy between two stops splits the route: that stretch is dashed.
  const crossesBusy = (a: TimedStop, b: TimedStop) => busy.some((x) => x.starts >= a.ends && x.ends <= b.starts)
  const drawn = spreadPins(pinned.map((s) => xy(s.at)))
  const legs = pinned.slice(1).map((s, i) => ({ a: drawn[i]!, b: drawn[i + 1]!, dashed: crossesBusy(pinned[i]!.t, s.t) }))
  const home = start ? xy(start) : null
  const first = drawn[0]!
  const missing = timed.length - pinned.length

  return (
    <figure className="m-0 grid gap-2" data-testid="plan-map">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={sentence}
        focusable="false"
        className="block h-auto w-full rounded-xl border border-[#E7E6EB]"
        style={{ background: GROUND }}
      >
        {home && (
          <line x1={home.x} y1={home.y} x2={first.x} y2={first.y} stroke="#85838A" strokeWidth={2} strokeDasharray="2 5" strokeLinecap="round" />
        )}
        {legs.map((l, i) => (
          <line
            key={i}
            x1={l.a.x}
            y1={l.a.y}
            x2={l.b.x}
            y2={l.b.y}
            stroke="#1D1C1D"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeDasharray={l.dashed ? '7 6' : undefined}
            data-busy={l.dashed || undefined}
          />
        ))}
        {home && (
          <g data-testid="plan-map-start">
            <circle cx={home.x} cy={home.y} r={9} fill="#FFFFFF" stroke="#1D1C1D" strokeWidth={2} />
            <circle cx={home.x} cy={home.y} r={3.5} fill="#1D1C1D" />
          </g>
        )}
        {/* Drawn last to first, so stop 1 sits on top where pins meet. */}
        {pinned.map((s, i) => ({ s, p: drawn[i]! })).reverse().map(({ s, p }) => {
          return (
            <g key={s.n} transform={`translate(${p.x - 22 * PIN} ${p.y - 54 * PIN}) scale(${PIN})`} data-testid="plan-map-pin">
              <path d={PIN_PATH} fill="#1D1C1D" stroke="#FFFFFF" strokeWidth={2.5} />
              <text x={22} y={27.5} textAnchor="middle" fill="#FFFFFF" fontSize={20} fontWeight={600} fontFamily="inherit">
                {s.n}
              </text>
            </g>
          )
        })}
      </svg>
      <figcaption className="font-subhead text-sm text-charcoal">
        Straight lines between stops{busy.length ? ', dashed across Busy' : ''}. Use the route for turn-by-turn directions.
        {missing > 0 && ` ${missing} ${missing === 1 ? 'stop has' : 'stops have'} no map pin.`}
      </figcaption>
    </figure>
  )
}
