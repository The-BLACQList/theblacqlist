// Ticket 453: tickets and booking, photos and video on an event.
//   * one reader checks the ticket fields for both forms
//   * the ticket section and the when-and-where section never write each other's
//     columns
//   * an event's photo and video limits follow its owner's plan
//   * the public page: button, Sold Out, note, Video tab
//   * a saved time comes back as the time that was typed

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { EntityPageData } from '@/types'

const h = vi.hoisted(() => ({
  user: { id: 'u1' } as { id: string } | null,
  listing: null as Record<string, unknown> | null,
  saved: { cta_type: 'get-tickets' } as Record<string, unknown> | null,
  updates: [] as Record<string, unknown>[],
  updateFinds: true,
  updateError: null as { message: string } | null,
  revalidated: [] as string[],
  plan: { ok: true, value: 'growth' } as { ok: true; value: string } | { ok: false; error: string },
  filters: [] as [string, unknown][],
  photoCount: 0,
}))

vi.mock('@/lib/dashboard/guard', () => ({
  getOwnerSession: async () => (h.user ? { user: h.user } : null),
}))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }))
vi.mock('next/cache', () => ({ revalidatePath: (p: string) => h.revalidated.push(p) }))
vi.mock('@/lib/stripe/jobPostings', () => ({ ownerPlanTier: vi.fn(async () => h.plan) }))
vi.mock('@/lib/marketplace/entitlements', () => ({ offerGrowthTo: async () => false }))
vi.mock('@/lib/supabase/server', () => {
  const from = (table: string) => {
    let updating = false
    const b = {
      select: () => b,
      eq: (c: string, v: unknown) => (h.filters.push([`${table}.${c}`, v]), b),
      is: () => b,
      order: () => b,
      limit: () => b,
      insert: () => b,
      update: (row: Record<string, unknown>) => ((updating = true), h.updates.push(row), b),
      single: async () => ({ data: { id: 'm1' }, error: null }),
      maybeSingle: async () => ({
        data: table === 'listings' ? h.listing : table === 'listing_details_event' ? h.saved : null,
        error: null,
      }),
      then: (ok: (v: unknown) => void) =>
        ok(
          updating
            ? { data: h.updateFinds ? [{ listing_id: 'e1' }] : [], error: h.updateError }
            : { data: [], count: h.photoCount, error: null }
        ),
    }
    return b
  }
  const storage = { from: () => ({ upload: async () => ({ error: null }), remove: async () => ({}) }) }
  return {
    createClient: async () => ({ from }),
    createServiceClient: () => ({ from, storage }),
  }
})

import { ownerPlanTier } from '@/lib/stripe/jobPostings'
import { BasicInfoSection } from '@/components/dashboard/BasicInfoSection'
import { MediaGrid } from '@/components/dashboard/MediaGrid'
import { updateEventDetailsAction } from '@/lib/actions/dashboard/updateEventDetails'
import { updateEventTicketsAction } from '@/lib/actions/dashboard/updateEventTickets'
import { EntityEventDetails } from '@/components/entity-page/EntityEventDetails'
import { playableVideos } from '@/components/entity-page/EntityVideoSection'
import { isoToWallTime, wallTimeToIso } from '@/lib/events/eventZone'
import {
  EVENT_BUTTONS,
  TICKET_LINK_ERROR,
  TICKET_NOTES_MAX,
  eventButtonLabel,
  isWebLink,
  readEventTickets,
} from '@/lib/events/tickets'
import { mediaTier } from '@/lib/listings/mediaTier'
import { storeListingImage } from '@/lib/media/storeListingImage'

const form = (fields: Record<string, string>) => {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.set(k, v)
  return f
}

beforeEach(() => {
  vi.clearAllMocks()
  h.user = { id: 'u1' }
  h.listing = {
    id: 'e1',
    slug: 'jazz-night',
    status: 'published',
    entity_type: 'event',
    tier: 'free',
    owner_user_id: 'u1',
    cities: { slug: 'atlanta' },
  }
  h.saved = { cta_type: 'get-tickets' }
  h.updates.length = 0
  h.filters.length = 0
  h.revalidated.length = 0
  h.updateFinds = true
  h.updateError = null
  h.plan = { ok: true, value: 'growth' }
  h.photoCount = 0
})

describe('reading the ticket fields', () => {
  it('reads all five', () => {
    expect(
      readEventTickets(
        form({
          cta_type: 'book',
          ticket_url: ' https://tickets.example.com/1 ',
          price_text: '$20',
          tickets_sold_out: 'true',
          ticket_notes: 'Doors at 7.\r\n21+',
        })
      )
    ).toEqual({
      ok: true,
      value: {
        cta_type: 'book',
        ticket_url: 'https://tickets.example.com/1',
        price_text: '$20',
        tickets_sold_out: true,
        ticket_notes: 'Doors at 7.\n21+',
      },
    })
  })

  it('every field may be empty', () => {
    expect(readEventTickets(new FormData())).toEqual({
      ok: true,
      value: {
        cta_type: 'get-tickets',
        ticket_url: null,
        price_text: null,
        tickets_sold_out: false,
        ticket_notes: null,
      },
    })
  })

  it.each(['tickets.example.com', 'javascript:alert(1)', 'https://', 'http://nodot', 'ftp://a.com'])(
    'refuses %s as a link',
    (url) => {
      expect(isWebLink(url)).toBe(false)
      expect(readEventTickets(form({ ticket_url: url }))).toEqual({
        ok: false,
        error: TICKET_LINK_ERROR,
        field: 'ticket_url',
      })
    }
  )

  it('refuses an unknown button, and keeps a retired one only when the event has it', () => {
    expect(readEventTickets(form({ cta_type: 'buy-crypto' }))).toMatchObject({ field: 'cta_type' })
    expect(readEventTickets(form({ cta_type: 'visit' }))).toMatchObject({ field: 'cta_type' })
    expect(readEventTickets(form({ cta_type: 'visit' }), 'visit')).toMatchObject({ ok: true })
    expect(readEventTickets(form({ cta_type: 'visit' }), 'rsvp')).toMatchObject({ ok: false })
  })

  it('counts a line break once, as the box does', () => {
    const lines = `${'a'.repeat(TICKET_NOTES_MAX - 2)}\r\nb`
    expect(readEventTickets(form({ ticket_notes: lines }))).toMatchObject({ ok: true })
    expect(readEventTickets(form({ ticket_notes: `${lines}c` }))).toMatchObject({
      field: 'ticket_notes',
    })
    expect(readEventTickets(form({ price_text: 'x'.repeat(81) }))).toMatchObject({
      field: 'price_text',
    })
  })

  it('labels every button, old ones included', () => {
    expect(EVENT_BUTTONS.map((b) => eventButtonLabel(b.value))).toEqual([
      'Get Tickets',
      'RSVP',
      'Register',
      'Book Now',
      'Learn More',
    ])
    expect(eventButtonLabel('visit')).toBe('Visit')
    expect(eventButtonLabel('contact')).toBe('Contact')
    expect(eventButtonLabel(null)).toBe('Get Tickets')
  })
})

describe('saving Tickets & Booking', () => {
  const good = { listing_id: 'e1', cta_type: 'rsvp', ticket_url: 'https://a.com/x' }

  it('writes only ticket columns and refreshes the public page', async () => {
    expect(await updateEventTicketsAction(null, form(good))).toEqual({ success: true })
    expect(h.updates).toEqual([
      {
        cta_type: 'rsvp',
        ticket_url: 'https://a.com/x',
        cta_url: 'https://a.com/x',
        price_text: null,
        tickets_sold_out: false,
        ticket_notes: null,
      },
    ])
    expect(h.filters).toContainEqual(['listings.owner_user_id', 'u1'])
    expect(h.revalidated).toEqual(['/atlanta/event/jazz-night', '/dashboard/pages/e1/edit'])
  })

  it('clears the old link everywhere when the link is removed', async () => {
    await updateEventTicketsAction(null, form({ ...good, ticket_url: '' }))
    expect(h.updates[0]).toMatchObject({ ticket_url: null, cta_url: null })
  })

  it('refuses a signed-out visitor, a page that isn’t theirs, and a page that isn’t an event', async () => {
    h.user = null
    expect(await updateEventTicketsAction(null, form(good))).toHaveProperty('error')
    h.user = { id: 'u1' }
    h.listing = { ...h.listing, entity_type: 'business' }
    expect(await updateEventTicketsAction(null, form(good))).toHaveProperty('error')
    h.listing = null
    expect(await updateEventTicketsAction(null, form(good))).toHaveProperty('error')
    expect(h.updates).toHaveLength(0)
  })

  it('never says saved when nothing was', async () => {
    h.updateFinds = false
    expect(await updateEventTicketsAction(null, form(good))).toHaveProperty('error')
    h.updateFinds = true
    h.updateError = { message: 'denied' }
    expect(await updateEventTicketsAction(null, form(good))).toHaveProperty('error')
  })

  it('saving when and where leaves the tickets alone', async () => {
    const result = await updateEventDetailsAction(
      null,
      form({
        listing_id: 'e1',
        starts_at: '2027-03-01T19:00',
        venue_name: 'The Hall',
        ticket_url: 'https://stale.example.com',
      })
    )
    expect(result).toEqual({ success: true })
    const written = h.updates.flatMap((u) => Object.keys(u))
    expect(written).toContain('starts_at')
    for (const col of ['ticket_url', 'cta_url', 'cta_type', 'price_text', 'ticket_notes', 'tickets_sold_out'])
      expect(written).not.toContain(col)
  })
})

describe('photo and video limits', () => {
  it('an event follows its owner’s plan; every other page its own', async () => {
    expect(await mediaTier({}, 'u1', { entity_type: 'event', tier: 'free' })).toEqual(h.plan)
    expect(ownerPlanTier).toHaveBeenCalledTimes(1)
    expect(await mediaTier({}, 'u1', { entity_type: 'business', tier: 'starter' })).toEqual({
      ok: true,
      value: 'starter',
    })
    expect(ownerPlanTier).toHaveBeenCalledTimes(1)
  })

  it('a Growth owner’s event takes a fourth photo; a Free owner’s does not', async () => {
    const { createClient } = await import('@/lib/supabase/server')
    const supabase = (await createClient()) as never
    const add = () =>
      storeListingImage({
        supabase,
        userId: 'u1',
        listingId: 'e1',
        role: 'gallery',
        image: { bytes: Buffer.from('x'), contentType: 'image/webp', ext: 'webp' } as never,
      })
    h.photoCount = 3
    expect(await add()).toMatchObject({ ok: true })
    h.plan = { ok: true, value: 'free' }
    expect(await add()).toMatchObject({ ok: false, code: 'PLAN_LIMIT' })
    h.plan = { ok: false, error: 'down' }
    expect(await add()).toMatchObject({
      ok: false,
      code: 'SERVER_ERROR',
      error: 'Could not check your plan. Please try again.',
    })
  })
})

describe('the public page', () => {
  const event = {
    starts_at: '2027-03-01T19:00:00Z',
    ends_at: null,
    is_online: false,
    venue_name: 'The Hall',
    ticket_url: 'https://a.com/x',
    cta_url: 'https://a.com/x',
    cta_type: 'book',
    price_text: '$20',
    tickets_sold_out: false,
    ticket_notes: 'Doors at 6. 21+',
  }
  const page = (over: object) =>
    renderToStaticMarkup(
      createElement(EntityEventDetails, {
        entity: { id: 'e1', event: { ...event, ...over } } as unknown as EntityPageData,
      })
    )

  it('shows the owner’s button, price and note', () => {
    const html = page({})
    expect(html).toContain('href="https://a.com/x"')
    expect(html).toContain('Book Now')
    expect(html).toContain('$20')
    expect(html).toContain('Doors at 6. 21+')
    expect(html).not.toContain('Sold Out')
  })

  it('Sold Out replaces the button and keeps Add to Calendar', () => {
    const html = page({ tickets_sold_out: true })
    expect(html).toContain('Sold Out')
    expect(html).not.toContain('https://a.com/x')
    expect(html).toContain('Add to Calendar')
  })

  it('no link, no ticket button', () => {
    expect(page({ ticket_url: null, cta_url: null })).not.toContain('Book Now')
  })

  it('counts only videos it can play, so the Video tab never opens on nothing', () => {
    const videos = (v: object[]) =>
      playableVideos({ details: { videos: v } } as unknown as EntityPageData).map((p) => p.id)
    expect(
      videos([
        { id: 'a', embed_url: 'https://youtu.be/abc', file_url: null },
        { id: 'b', embed_url: 'https://youtube.com/channel/x', file_url: null },
        { id: 'c', embed_url: null, file_url: 'https://x.co/v.mp4' },
      ])
    ).toEqual(['a', 'c'])
    expect(videos([])).toEqual([])
  })
})

describe('a saved time', () => {
  it('comes back as the time that was typed', () => {
    for (const typed of ['2027-03-01T19:00', '2027-07-04T00:05'])
      for (const tz of ['America/New_York', 'America/Chicago', 'Pacific/Honolulu'])
        expect(isoToWallTime(wallTimeToIso(typed, tz), tz)).toBe(typed)
    expect(isoToWallTime(null, 'America/Chicago')).toBe('')
    expect(isoToWallTime('nope', 'America/Chicago')).toBe('')
  })
})

describe('the editor speaks about an event', () => {
  const grid = (forEvent: boolean) =>
    renderToStaticMarkup(
      createElement(MediaGrid, {
        media: [],
        supabaseStorageUrl: 'https://x.co',
        listingId: 'e1',
        coverImagePath: null,
        photoLimit: 25,
        forEvent,
      } as never)
    )
  const basics = (forEvent: boolean) =>
    renderToStaticMarkup(
      createElement(BasicInfoSection, { listingId: 'e1', name: 'Jazz', tagline: null, forEvent })
    )

  it('a flyer can be added without calling it a real photo', () => {
    const html = grid(true)
    expect(html).toContain('A flyer or ad')
    expect(html).toContain('A real photo of the event, venue or people')
    expect(html).not.toContain('real photos of my business')
    // Neither is picked for the owner.
    expect(html).not.toMatch(/<input[^>]*type="radio"[^>]*checked/)
  })

  it('a business keeps its real-photo tick', () => {
    const html = grid(false)
    expect(html).toContain('These are real photos of my business, products or work.')
    expect(html).not.toContain('A flyer or ad')
  })

  it('the name box says Event Name on an event only', () => {
    expect(basics(true)).toContain('Event Name')
    expect(basics(true)).not.toMatch(/business/i)
    expect(basics(false)).toContain('Business Name')
  })
})
