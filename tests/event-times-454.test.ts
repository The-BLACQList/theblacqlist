// Ticket 454: an event happens on the clock where it is held.
//   * what an owner types is saved as that zone's exact moment, whatever clock
//     the server runs on, and comes back as typed
//   * every page shows it on the event's clock, never the server's or reader's
//   * the calendar file for a saved day puts it at the right moment

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ updates: [] as Record<string, unknown>[] }))

vi.mock('@/lib/dashboard/guard', () => ({ getOwnerSession: async () => ({ user: { id: 'u1' } }) }))
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {}, refresh: () => {} }) }))
vi.mock('@/lib/listings/eventGeocode', () => ({ mapEventVenue: async () => {} }))
vi.mock('@/lib/supabase/server', () => {
  const from = (table: string) => {
    const b: Record<string, unknown> = {}
    for (const k of ['select', 'eq', 'is', 'in', 'limit', 'order']) b[k] = () => b
    b.update = (row: Record<string, unknown>) => {
      if (table === 'listing_details_event') h.updates.push(row)
      return b
    }
    b.maybeSingle = async () => ({
      data: { id: 'e1', slug: 'jazz-night', entity_type: 'event', cities: { slug: 'chicago' } },
      error: null,
    })
    b.then = (ok: (v: unknown) => void) => ok({ data: [{ listing_id: 'e1' }], error: null })
    return b
  }
  return { createClient: async () => ({ from }), createServiceClient: () => ({ from }) }
})

import { SubmitEventForm } from '@/components/listings/SubmitEventForm'
import { eventWhenLine } from '@/components/entity-page/EntityEventDetails'
import { dayCalendar } from '@/lib/account/dayCalendar'
import { updateEventDetailsAction } from '@/lib/actions/dashboard/updateEventDetails'
import {
  EVENT_ZONES,
  eventDateKey,
  eventZone,
  formatEventDay,
  formatEventTime,
  isoToWallTime,
  listedZone,
  submittedZone,
  suggestedZone,
  wallTimeToIso,
  zoneForState,
} from '@/lib/events/eventZone'
import { formatEventDate } from '@/lib/listings/cardFacts'
import { US_STATES } from '@/lib/search/usStates'

const NY = 'America/New_York'
const CHI = 'America/Chicago'
const LA = 'America/Los_Angeles'

const form = (fields: Record<string, string>) => {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.set(k, v)
  return f
}

beforeEach(() => {
  h.updates = []
})

describe('a typed time', () => {
  it('is the moment it happens where the event is held', () => {
    expect(wallTimeToIso('2027-03-05T19:00', NY)).toBe('2027-03-06T00:00:00.000Z')
    expect(wallTimeToIso('2027-03-05T19:00', CHI)).toBe('2027-03-06T01:00:00.000Z')
    expect(wallTimeToIso('2027-07-05T19:00', LA)).toBe('2027-07-06T02:00:00.000Z')
    expect(wallTimeToIso('2027-07-05T19:00', 'America/Phoenix')).toBe('2027-07-06T02:00:00.000Z')
  })

  it('comes back as typed in every zone, on both sides of a clock change', () => {
    const typed = ['2027-03-13T23:30', '2027-03-14T01:30', '2027-03-14T03:30', '2027-11-06T23:59', '2027-11-07T03:00', '2028-02-29T00:00']
    for (const { value } of EVENT_ZONES)
      for (const t of typed) expect(isoToWallTime(wallTimeToIso(t, value), value), `${t} ${value}`).toBe(t)
  })

  it('is refused when it is not a real date and time', () => {
    for (const bad of ['', 'nope', '2027-02-30T10:00', '2027-13-01T10:00', '2027-01-01T24:00', '2027-01-01T10:60', '2027-01-01'])
      expect(wallTimeToIso(bad, NY), bad).toBeNull()
  })
})

describe('the zone', () => {
  it('is known for every state', () => {
    for (const s of US_STATES) expect(zoneForState(s.code), s.code).not.toBeNull()
    expect(zoneForState(' il ')).toBe(CHI)
    expect(zoneForState('ZZ')).toBeNull()
  })

  it('follows the State box until the owner picks one', () => {
    const base = { picked: null, saved: null, savedState: null, state: '', browser: null }
    expect(suggestedZone(base)).toBe(NY)
    expect(suggestedZone({ ...base, browser: LA })).toBe(LA)
    expect(suggestedZone({ ...base, browser: LA, state: 'IL' })).toBe(CHI)
    expect(suggestedZone({ ...base, browser: LA, state: 'IL', picked: NY })).toBe(NY)
  })

  it('keeps what was saved, unless the state moves to another zone', () => {
    // El Paso: Texas, on Mountain Time by the owner's choice.
    const saved = { picked: null, saved: 'America/Denver', savedState: 'TX', state: 'TX', browser: NY }
    expect(suggestedZone(saved)).toBe('America/Denver')
    expect(suggestedZone({ ...saved, state: '' })).toBe('America/Denver')
    expect(suggestedZone({ ...saved, state: 'CA' })).toBe(LA)
  })

  it('matches a browser to the list by its clock', () => {
    expect(listedZone('America/Detroit')).toBe(NY)
    expect(listedZone('Europe/London')).toBeNull()
    expect(listedZone('junk')).toBeNull()
  })

  it('on the server: the box, else the state, else Eastern', () => {
    expect(submittedZone(LA, 'IL')).toBe(LA)
    expect(submittedZone('junk', 'IL')).toBe(CHI)
    expect(submittedZone(null, null)).toBe(NY)
    expect(eventZone(null)).toBe(NY)
  })
})

describe('saving When & Where', () => {
  const good = { listing_id: 'e1', starts_at: '2027-03-05T19:00', ends_at: '2027-03-05T22:00', venue_name: 'The Hall', state_text: 'IL' }

  it('saves the exact moments and the zone', async () => {
    expect(await updateEventDetailsAction(null, form({ ...good, timezone: CHI }))).toEqual({ success: true })
    expect(h.updates[0]).toMatchObject({
      starts_at: '2027-03-06T01:00:00.000Z',
      ends_at: '2027-03-06T04:00:00.000Z',
      timezone: CHI,
    })
  })

  it('without the box, uses the state', async () => {
    await updateEventDetailsAction(null, form(good))
    expect(h.updates[0]).toMatchObject({ timezone: CHI, starts_at: '2027-03-06T01:00:00.000Z' })
  })

  it('still refuses an end before the start', async () => {
    const res = await updateEventDetailsAction(null, form({ ...good, ends_at: '2027-03-05T18:00' }))
    expect(res).toMatchObject({ field: 'ends_at' })
    expect(h.updates).toHaveLength(0)
  })
})

describe('showing it', () => {
  // 7 PM Friday in Chicago: already Saturday on a UTC server.
  const starts_at = '2027-03-06T01:00:00.000Z'

  it('says the day and time on the event’s clock, with its zone', () => {
    expect(eventWhenLine({ starts_at, ends_at: '2027-03-06T04:00:00.000Z', timezone: CHI })).toBe(
      'Friday, March 5, 2027 · 7:00 PM – 10:00 PM CST'
    )
    expect(eventWhenLine({ starts_at, ends_at: null, timezone: null })).toBe('Friday, March 5, 2027 · 8:00 PM EST')
    expect(eventWhenLine({ starts_at, ends_at: '2027-03-06T07:00:00.000Z', timezone: CHI })).toBe(
      'Friday, March 5, 2027, 7:00 PM → Saturday, March 6, 2027, 1:00 AM CST'
    )
  })

  it('cards and lists use the same day', () => {
    expect(formatEventDate({ event_starts_at: starts_at, event_timezone: CHI })).toBe('Fri, Mar 5')
    expect(formatEventDate({ event_starts_at: null })).toBe('')
    expect(formatEventDay('nope', CHI)).toBe('')
    expect(formatEventTime(starts_at, CHI)).toBe('7:00 PM')
    expect(eventDateKey(starts_at, CHI)).toBe('2027-03-05')
  })

  it('the Add an Event form has a Time Zone box with the whole list', () => {
    const html = renderToStaticMarkup(createElement(SubmitEventForm, { categories: [] } as never))
    expect(html).toContain('name="timezone"')
    for (const z of EVENT_ZONES) expect(html).toContain(z.label)
  })
})

describe('the calendar file for a saved day', () => {
  it('puts an event at its own moment, and a visit on the member’s clock', () => {
    const stop = (id: string, event: object | null) => ({
      starts: 19 * 60,
      ends: 20 * 60,
      help: [],
      hoursLine: null,
      travel: null,
      place: { id, name: id, href: `/${id}`, event, kind: 'general', street: null, city: null, state: null, zip: null, category: null },
    })
    const file = dayCalendar({
      date: '2027-03-05',
      tz: NY,
      timed: [stop('show', { starts: 19 * 60, minutes: 60, tz: CHI }), stop('cafe', null)] as never,
      site: 'https://theblacqlist.com',
      now: new Date('2027-03-01T12:00:00Z'),
    })
    expect(file.match(/DTSTART:\S+/g)).toEqual(['DTSTART:20270306T010000Z', 'DTSTART:20270306T000000Z'])
  })
})
