import {
  clock,
  durationLabel,
  hasStreet,
  nextDoor,
  rangeLabel,
  shortClock,
  type Busy,
  type StartLeg,
  type TimedStop,
  type TravelMode,
} from '@/lib/account/dayPlanner'
import { purposeOf } from '@/lib/account/dayWords'

// Ticket 414 round 4, the day strip (founder 12-21: S-A Hour Ruler + Key).
// The words come first, outside the picture: "5 Stops · 9:55 AM to 5 PM" and
// "Busy 2 to 3 PM · 40 min Driving · 40 min Free". Then hour ticks over a bar
// of numbered stop blocks sized to time, drive lines and flat grey Busy with
// its word under it, then a numbered key. The totals add up to the span
// (Creative S3): stops + driving + free + Busy = leaving to the last stop's end.

export type SegmentKind = 'stop' | 'drive' | 'busy' | 'free'

export interface Segment {
  kind: SegmentKind
  starts: number
  ends: number
  /** The stop's number (1-based), on stops and the leg into them. */
  n?: number
}

export interface DayTotals {
  /** Leaving for the first stop (or its start, with no start point). */
  from: number
  /** The last stop's end. */
  to: number
  stop: number
  drive: number
  busy: number
  free: number
  /** Every minute from `from` to `to`, in order, with no gaps or overlaps. */
  segments: Segment[]
}

/**
 * The day's minutes from leaving to the last stop's end, as stops, legs, Busy
 * and free time. Each leg sits right before its stop (Leave By to the start).
 * Where two overlap (an event that clashes with Busy), the earlier one keeps
 * the minutes, so the totals still add up.
 */
export function dayTotals(timed: readonly TimedStop[], busy: readonly Busy[], start: StartLeg | null): DayTotals | null {
  if (timed.length === 0) return null
  const raw: Segment[] = []
  timed.forEach((t, i) => {
    // A next-door hop isn't driving: its minutes count as free (Creative 12-21).
    const trip = i === 0 ? start?.travel : t.travel
    const leg = trip && !nextDoor(trip) ? trip.minutes : 0
    if (leg > 0) raw.push({ kind: 'drive', starts: t.starts - leg, ends: t.starts, n: i + 1 })
    raw.push({ kind: 'stop', starts: t.starts, ends: t.ends, n: i + 1 })
  })
  const from = Math.min(...raw.map((r) => r.starts))
  const to = timed[timed.length - 1]!.ends
  for (const b of busy) {
    const a = Math.max(from, b.starts)
    const z = Math.min(to, b.ends)
    if (z > a) raw.push({ kind: 'busy', starts: a, ends: z })
  }
  raw.sort((a, b) => a.starts - b.starts || a.ends - b.ends)
  const segments: Segment[] = []
  let at = from
  for (const r of raw) {
    const a = Math.max(r.starts, at)
    const z = Math.min(r.ends, to)
    if (z <= a) continue
    if (a > at) segments.push({ kind: 'free', starts: at, ends: a })
    segments.push({ ...r, starts: a, ends: z })
    at = z
  }
  if (at < to) segments.push({ kind: 'free', starts: at, ends: to })
  const sum = (k: SegmentKind) => segments.reduce((n, s) => n + (s.kind === k ? s.ends - s.starts : 0), 0)
  return { from, to, stop: sum('stop'), drive: sum('drive'), busy: sum('busy'), free: sum('free'), segments }
}

export interface StripTick {
  /** Percent across the bar. */
  left: number
  label: string
  /** How the label hangs off its tick, so the first and last stay inside. */
  align: 'start' | 'center' | 'end'
}

export interface StripModel {
  /** "5 In-Person Stops · 9:55 AM to 5 PM" ("In-Person" only when every stop has a street) */
  summary: string
  /** "Busy 2 to 3 PM · 40 min Driving · 40 min Free"; empty when there's nothing to add. */
  detail: string
  /** The picture's one sentence (Creative B4): generated from the plan. */
  img: string
  ticks: StripTick[]
  /** Stops, legs and Busy on the bar; free time is the bar showing through. */
  blocks: { kind: Exclude<SegmentKind, 'free'>; left: number; width: number; n?: number }[]
  /** Where each "Busy" word sits under its block, in percent. */
  busyWords: number[]
  /** "1 Coffee 10:00". */
  key: { n: number; purpose: string; time: string }[]
  totals: DayTotals
}

const pct = (m: number, a: number, z: number) => Math.round(((m - a) / (z - a)) * 10000) / 100

/** The strip for a day, or null with no stops. */
export function dayStrip(
  timed: readonly TimedStop[],
  w: { start: number; until: number; busy: readonly Busy[]; mode: TravelMode },
  start: StartLeg | null
): StripModel | null {
  const totals = dayTotals(timed, w.busy, start)
  if (!totals) return null
  const n = timed.length
  const busyIn = [...w.busy].filter((b) => b.ends > totals.from && b.starts < totals.to).sort((a, b) => a.starts - b.starts)
  // Round 5 promise (board v3, Creative S1): "In-Person" when every stop has a public street.
  const inPerson = timed.every((t) => hasStreet(t.place)) ? 'In-Person ' : ''
  const summary = `${n} ${inPerson}${n === 1 ? 'Stop' : 'Stops'} · ${shortClock(totals.from)} to ${shortClock(totals.to)}`
  const busyWords = busyIn.map((b) => rangeLabel(b.starts, b.ends))
  const detail = [
    busyWords.length ? `Busy ${busyWords.join(', ')}` : null,
    totals.drive ? `${durationLabel(totals.drive)} ${w.mode === 'walk' ? 'Walking' : 'Driving'}` : null,
    totals.free ? `${durationLabel(totals.free)} Free` : null,
  ]
    .filter(Boolean)
    .join(' · ')
  const img =
    `Day strip, your plan ${rangeLabel(w.start, w.until)}: ${n} ${n === 1 ? 'stop' : 'stops'} from ` +
    `${shortClock(totals.from)} to ${shortClock(totals.to)}` +
    (busyWords.length ? `, Busy ${busyWords.join(' and ')}.` : '.')

  // The bar runs from the half hour before leaving (or the plan's From) to the
  // hour after the later of Until and the last stop's end.
  const a = Math.floor(Math.min(totals.from, w.start) / 30) * 30
  const z = Math.ceil(Math.max(totals.to, Math.min(w.until, 24 * 60)) / 60) * 60
  const hours = (z - a) / 60
  const step = hours <= 4 ? 60 : hours <= 10 ? 120 : 240
  const ticks: StripTick[] = []
  for (let m = Math.ceil(a / step) * step; m <= z; m += step) {
    const left = pct(m, a, z)
    ticks.push({ left, label: shortClock(m), align: left < 3 ? 'start' : left > 97 ? 'end' : 'center' })
  }
  const blocks = totals.segments
    .filter((s): s is Segment & { kind: Exclude<SegmentKind, 'free'> } => s.kind !== 'free')
    .map((s) => ({ kind: s.kind, left: pct(s.starts, a, z), width: pct(s.ends, a, z) - pct(s.starts, a, z), ...(s.kind === 'stop' ? { n: s.n } : {}) }))
  const words = totals.segments
    .filter((s) => s.kind === 'busy')
    .map((s) => Math.min(94, Math.max(6, pct((s.starts + s.ends) / 2, a, z))))
  return {
    summary,
    detail,
    img,
    ticks,
    blocks,
    busyWords: words,
    key: timed.map((t, i) => ({ n: i + 1, purpose: purposeOf(t.place, t.starts), time: clock(t.starts).replace(/ (AM|PM)$/, '') })),
    totals,
  }
}
