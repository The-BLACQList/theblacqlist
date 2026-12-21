// =============================================================================
// Ticket 423 (Signed-In Refresh): Owner Page Tools
// =============================================================================
// Every page tool renders in ToolPage while FEATURE_SIGNED_IN_REFRESH is on and
// keeps today's markup while it is off. Special Hours is rebuilt on board v3.
// vitest runs in node, so views render to static markup.
// =============================================================================

import { readFileSync } from 'node:fs'
import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/actions/dashboard/hoursOverrides', () => ({
  saveHoursOverrideAction: vi.fn(),
  deleteHoursOverrideAction: vi.fn(),
}))
vi.mock('@/lib/actions/dashboard/updateListingStatus', () => ({ updateListingStatusAction: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))

import { ToolPage } from '@/components/signed-in/owner/ToolPage'
import { SpecialHoursTool } from '@/components/signed-in/owner/SpecialHoursTool'
import { EventsTool } from '@/components/signed-in/owner/EventsTool'
import { futureDateKey } from '@/lib/listings/hoursOverrides'

const read = (p: string) => readFileSync(p, 'utf8')
const TOOL = (name: string) => `app/dashboard/pages/[entityId]/${name}/page.tsx`

const TOOLS = [
  'bookings',
  'credentials',
  'documents',
  'edit',
  'events',
  'events/new',
  'highlights',
  'locations',
  'media',
  'offerings',
  'posts',
  'special-hours',
  'team',
  'verification',
]

const NEW_FILES = [
  'components/signed-in/owner/ToolPage.tsx',
  'components/signed-in/owner/SpecialHoursTool.tsx',
  'components/signed-in/owner/EventsTool.tsx',
  'components/signed-in/owner/EditHeader.tsx',
]

type ToolProps = ComponentProps<typeof ToolPage>

const PAGE = { id: 'p1', name: 'Sweet Hands Bakery', status: 'published' }

describe('every page tool gates on the refresh flag', () => {
  it.each(TOOLS)('%s branches on signedInRefresh and uses the frame', (name) => {
    const src = read(TOOL(name))
    expect(src).toContain("isFeatureEnabled('signedInRefresh')")
    expect(src).toMatch(/<ToolPage\b|<EventsTool\b|<EditHeader\b/)
  })

  it('test-bound headings keep their words', () => {
    expect(read(TOOL('verification'))).toContain('title="Get Verified"')
    expect(read(TOOL('posts'))).toContain('Happening Now')
  })
})

describe('new files follow the canon', () => {
  it.each(NEW_FILES)('%s has no gold, em dash, bare BLACQList or text under 12px', (f) => {
    const src = read(f)
    expect(src).not.toMatch(/amber-gold|light-gold/)
    expect(src).not.toContain('\u2014')
    expect(src).not.toMatch(/(?<!The )BLACQList/)
    expect(src).not.toMatch(/text-\[(\d|1[01])px\]/)
  })

  it('manager overrides keep gold off the page while the flag is on', () => {
    for (const f of [
      'components/dashboard/OfferingsList.tsx',
      'components/dashboard/AddOfferingForm.tsx',
      'components/dashboard/MediaGrid.tsx',
      'components/dashboard/VerificationUploadForm.tsx',
      'components/listings/SubmitEventForm.tsx',
    ]) {
      const src = read(f)
      const lines = src.split('\n').filter((l) => /(?<![\w:/-])bg-amber-gold(?![\w/])/.test(l))
      for (const l of lines) expect(l, f).toContain('look-new:bg-ground')
    }
  })
})

describe('ToolPage', () => {
  it('goes back to the editor under the page name, with one h1', () => {
    const html = renderToStaticMarkup(
      createElement(ToolPage, { page: PAGE, tool: 'team', title: 'Team', sub: 'One line.' } as ToolProps, 'body')
    )
    expect(html).toContain('data-testid="tool-page"')
    expect(html).toContain('data-tool="team"')
    expect(html).toContain('href="/dashboard/pages/p1/edit"')
    expect(html).toContain('Sweet Hands Bakery')
    expect(html.match(/<h1/g)).toHaveLength(1)
  })

  it('says what will not show while the page is not live', () => {
    const html = renderToStaticMarkup(
      createElement(
        ToolPage,
        { page: { ...PAGE, status: 'draft' }, tool: 'team', title: 'Team', hidden: 'Your team' } as ToolProps,
        'body'
      )
    )
    expect(html).toContain('Your team won\u2019t show until it is.')
    expect(html).toContain('Finish Your Page')
  })
})

describe('Special Hours on board v3', () => {
  const src = read('components/signed-in/owner/SpecialHoursTool.tsx')

  it('marks the day name Optional, with its hint', () => {
    const html = renderToStaticMarkup(createElement(SpecialHoursTool, { listingId: 'p1', initial: [] }))
    expect(html).toContain('Name for This Day')
    expect(html).toContain('Optional')
    expect(html).toContain('Shoppers see it next to the date, like Inventory Day.')
  })

  it('stacks the two times under 360px (U13)', () => {
    expect(src).toContain('min-[360px]:grid-cols-2')
  })

  it('has one Primary, never the banned line', () => {
    const html = renderToStaticMarkup(createElement(SpecialHoursTool, { listingId: 'p1', initial: [] }))
    expect(html).toContain('Add These Hours')
    expect(html.match(/bg-ground text-white/g)).toHaveLength(1)
    expect(html).not.toMatch(/Apply Every Day/i)
    expect(html).toContain('No Special Hours Yet')
  })

  it('lists days set with one Edit each', () => {
    const day = futureDateKey(new Date(), 5)
    const html = renderToStaticMarkup(
      createElement(SpecialHoursTool, {
        listingId: 'p1',
        initial: [{ date: day, closed: true, open: null, close: null, label: 'Inventory Day' }],
      })
    )
    expect(html).toContain('Coming Up')
    expect(html).toContain('One day set.')
    expect(html).toContain('Closed')
    expect(html).toContain('aria-label="Edit Inventory Day Hours"')
  })
})

describe('Events on the kit', () => {
  const base = {
    page: PAGE,
    allowance: null,
    canStart: true,
    lockedLine: null,
    growthHref: null,
    quotaFailed: false,
    atLimit: false,
    failed: false,
    upcoming: [],
    past: [],
  }

  it('shows the empty state and New Event as the one Primary', () => {
    const html = renderToStaticMarkup(createElement(EventsTool, base))
    expect(html).toContain('No Events Yet')
    expect(html).toContain('href="/dashboard/pages/p1/events/new"')
    expect(html.match(/bg-ground text-white/g)).toHaveLength(1)
  })

  it('shows status as a pill, never the raw word', () => {
    const html = renderToStaticMarkup(
      createElement(EventsTool, {
        ...base,
        upcoming: [
          {
            id: 'e1',
            name: 'Spring Market',
            status: 'pending',
            startsAt: '2099-04-01T15:00:00Z',
            endsAt: null,
            publicUrl: '/atlanta/events/spring-market',
          },
        ],
      })
    )
    expect(html).toContain('Spring Market')
    expect(html).toContain('In Review')
    expect(html).not.toMatch(/>pending</)
    expect(html).toContain('aria-label="Edit Spring Market"')
  })

  it('shows a locked plan as a note with the plan link', () => {
    const html = renderToStaticMarkup(
      createElement(EventsTool, {
        ...base,
        canStart: false,
        lockedLine: 'Events come with the Growth Plan.',
        growthHref: '/dashboard/upgrade?page=p1',
      })
    )
    expect(html).toContain('See the Growth Plan')
    expect(html).not.toContain('/events/new')
  })
})
