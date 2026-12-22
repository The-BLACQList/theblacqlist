// Personalized Discover (ticket 446): the Events tab in date order, the events
// in someone's city first.
//
// The whole order is worked out before it's cut into pages, so a later page
// can't repeat or skip an event. Nothing personal but the city is used, and no
// plan or Featured week is read, so neither can matter.
//
// Pure. The read is eventsData.ts.

import { isEventOver } from '@/lib/events/eventOver'

export interface EventInOrder {
  listingId: string
  cityId: string | null
  /** ISO times. */
  startsAt: string | null
  endsAt: string | null
}

export interface EventOrder {
  /** Every coming event, in order. */
  ids: string[]
  /** How many of them, from the start, are in the city. 0 with no city. */
  inCity: number
}

const time = (iso: string | null) => (iso ? Date.parse(iso) : NaN)

/** Soonest first, one with no usable date last. The id settles a tie. */
function bySoonest(a: EventInOrder, b: EventInOrder): number {
  const [x, y] = [time(a.startsAt), time(b.startsAt)]
  if (Number.isNaN(x) !== Number.isNaN(y)) return Number.isNaN(x) ? 1 : -1
  return (Number.isNaN(x) ? 0 : x - y) || a.listingId.localeCompare(b.listingId)
}

/** The events still to come or going on: their city's by date, then the rest by date. */
export function orderEvents(events: readonly EventInOrder[], cityId: string | null, now: Date): EventOrder {
  const coming = events.filter((e) => !isEventOver(e.startsAt, e.endsAt, now)).sort(bySoonest)
  const theirs = coming.filter((e) => cityId !== null && e.cityId === cityId)
  const rest = coming.filter((e) => cityId === null || e.cityId !== cityId)
  return { ids: [...theirs, ...rest].map((e) => e.listingId), inCity: theirs.length }
}

export interface EventGroup {
  heading: string
  ids: string[]
}

/**
 * One page of the order. The headings only show when there are events both in
 * the city and outside it, and each only on a page that has some of its events.
 */
export function eventsOnPage(
  order: EventOrder,
  page: number,
  size: number,
  cityName: string | null
): { ids: string[]; groups: EventGroup[] } {
  const start = (page - 1) * size
  const ids = order.ids.slice(start, start + size)
  if (!cityName || order.inCity === 0 || order.inCity === order.ids.length) return { ids, groups: [] }
  const split = Math.min(Math.max(order.inCity - start, 0), ids.length)
  return {
    ids,
    groups: [
      { heading: `Events in ${cityName}`, ids: ids.slice(0, split) },
      { heading: 'More Events', ids: ids.slice(split) },
    ].filter((g) => g.ids.length > 0),
  }
}
