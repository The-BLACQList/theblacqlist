// =============================================================================
// Ticket 413 (My Account round 3, G1): Your {Month}, Been There, and the
// Progress and Stamps switch. The cultural rules (proposed DR-015):
//   R1  one date-only quiet-window helper, 26 Dec 00:00 to 1 Jan 23:59 local
//   R2  nothing sent or queued: no G1 file imports send, email or queue code
//   R3  no count line in the window; rows and dated stamps stay
//   R4  December closes 00:00 on 2 Jan; January's record opens then
//   R5  at most 5 rows a month, never 7 stamps in a view, one stamp per row
//   R6  only the stamp just tapped animates (a class only BeenThere adds on a tap)
//   R7  no holiday content, no red or green
// Plus: one row a week, untried picks drop out at the close, starts after the
// member's first Thursday, plain counts (no bar, no %, no "of"), D4 switch.
// =============================================================================

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/actions/account/beenThere', () => ({ beenThereAction: async () => ({ success: true, stamp: null }) }))
vi.mock('@/lib/actions/account/updateShowProgress', () => ({ updateShowProgressAction: async () => ({ success: true, on: true }) }))

import { BeenThere } from '@/components/account/refresh/member/BeenThere'
import { YourMonth } from '@/components/account/refresh/member/YourMonth'
import { PrivacyCard } from '@/components/signed-in/member/SettingsView'
import { pickWeekOf } from '@/lib/account/picks'
import { inQuietWindow, isQuietDate } from '@/lib/account/quietWindow'
import {
  MONTH_ROWS,
  composeYourMonth,
  countLine,
  hasStarted,
  monthDay,
  pickDateOf,
  recordClosesAt,
  recordMonthOf,
  recordOpensAt,
  type PickVisit,
} from '@/lib/account/yourMonth'

const NY = 'America/New_York'
const LA = 'America/Los_Angeles'
const TOKYO = 'Asia/Tokyo'

/** A UTC instant from a New York wall clock (December and January are EST, UTC-5). */
const nyAt = (date: string, time: string) => new Date(`${date}T${time}:00-05:00`)

function visit(over: Partial<PickVisit> & { pickWeek: string }): PickVisit {
  return {
    listingId: `l-${over.pickWeek}`,
    name: `Place ${over.pickWeek}`,
    href: `/atlanta/business/place-${over.pickWeek.toLowerCase()}`,
    pickedAt: `${pickDateOf(over.pickWeek)}T15:00:00Z`,
    tappedAt: null,
    ...over,
  }
}

describe('R1: the quiet window, one date-only helper', () => {
  it('holds at the four edges, in New York', () => {
    expect(inQuietWindow(nyAt('2026-12-25', '23:59'), NY)).toBe(false)
    expect(inQuietWindow(nyAt('2026-12-26', '00:00'), NY)).toBe(true)
    expect(inQuietWindow(nyAt('2027-01-01', '23:59'), NY)).toBe(true)
    expect(inQuietWindow(nyAt('2027-01-02', '00:00'), NY)).toBe(false)
  })

  it('follows the member’s own zone, not Eastern', () => {
    // 00:30 on the 26th in New York is still 21:30 on Christmas Day in Los Angeles.
    const t = nyAt('2026-12-26', '00:30')
    expect(inQuietWindow(t, NY)).toBe(true)
    expect(inQuietWindow(t, LA)).toBe(false)
    // Tokyo reaches 2 Jan while New York is still on 1 Jan.
    const u = nyAt('2027-01-01', '12:00')
    expect(inQuietWindow(u, NY)).toBe(true)
    expect(inQuietWindow(u, TOKYO)).toBe(false)
    // LA edges, in LA time (PST, UTC-8).
    expect(inQuietWindow(new Date('2026-12-26T00:00:00-08:00'), LA)).toBe(true)
    expect(inQuietWindow(new Date('2026-12-25T23:59:00-08:00'), LA)).toBe(false)
    expect(inQuietWindow(new Date('2027-01-01T23:59:00-08:00'), LA)).toBe(true)
    expect(inQuietWindow(new Date('2027-01-02T00:00:00-08:00'), LA)).toBe(false)
  })

  it('falls back to New York for no zone or a bad one', () => {
    const t = nyAt('2026-12-26', '00:30')
    expect(inQuietWindow(t, null)).toBe(true)
    expect(inQuietWindow(t, 'Not/AZone')).toBe(true)
  })

  it('is date-only: every hour of the seven days, none outside', () => {
    expect(['2026-12-26', '2026-12-29', '2026-12-31', '2027-01-01'].every(isQuietDate)).toBe(true)
    expect(['2026-12-25', '2027-01-02', '2026-11-26', '2026-01-26'].some(isQuietDate)).toBe(false)
  })
})

describe('R4: the close', () => {
  it('shows December through 1 Jan, and January from 2 Jan', () => {
    expect(recordMonthOf(nyAt('2027-01-01', '23:59'), NY)).toMatchObject({ year: 2026, month: 12, name: 'December' })
    expect(recordMonthOf(nyAt('2027-01-02', '00:00'), NY)).toMatchObject({ year: 2027, month: 1, name: 'January' })
    expect(recordMonthOf(nyAt('2026-12-01', '00:00'), NY)).toMatchObject({ month: 12 })
    expect(recordMonthOf(nyAt('2026-11-30', '23:59'), NY)).toMatchObject({ month: 11 })
  })

  it('closes December at 00:00 on 2 Jan, local, and every other month on the 1st', () => {
    expect(recordClosesAt({ year: 2026, month: 12, name: 'December' }, NY).toISOString()).toBe(nyAt('2027-01-02', '00:00').toISOString())
    expect(recordClosesAt({ year: 2026, month: 12, name: 'December' }, LA).toISOString()).toBe('2027-01-02T08:00:00.000Z')
    expect(recordOpensAt(2027, 2, NY).toISOString()).toBe(nyAt('2027-02-01', '00:00').toISOString())
  })

  it('drops untried picks at the close and keeps nothing of December in January', () => {
    const visits = [visit({ pickWeek: '2026-W51' }), visit({ pickWeek: '2026-W50', tappedAt: '2026-12-12T17:00:00Z' })]
    expect(composeYourMonth({ now: nyAt('2027-01-01', '20:00'), timezone: NY, visits, current: null })?.rows).toHaveLength(2)
    expect(composeYourMonth({ now: nyAt('2027-01-02', '09:00'), timezone: NY, visits, current: null })).toBeNull()
  })

  it('puts a pick tried after its month into the month it was tried', () => {
    const late = visit({ pickWeek: '2026-W48', tappedAt: '2026-12-02T17:00:00Z' }) // picked Thu 26 Nov
    const dec = composeYourMonth({ now: nyAt('2026-12-03', '09:00'), timezone: NY, visits: [late], current: null })
    expect(dec?.rows[0]).toMatchObject({ pickLine: 'Your Pick, Nov 26', stamp: 'Dec 2' })
  })
})

describe('R3: no running total in the window', () => {
  const visits = [
    visit({ pickWeek: '2026-W49', tappedAt: '2026-12-05T17:00:00Z' }),
    visit({ pickWeek: '2026-W50' }),
    visit({ pickWeek: '2026-W51', tappedAt: '2026-12-18T17:00:00Z' }),
  ]

  it('shows the count outside the window', () => {
    const m = composeYourMonth({ now: nyAt('2026-12-20', '10:00'), timezone: NY, visits, current: null })
    expect(m?.countLine).toBe('2 picks tried this month.')
  })

  it('drops the count inside it, keeping every row and its dated stamp', () => {
    for (const now of [nyAt('2026-12-26', '00:00'), nyAt('2026-12-31', '12:00'), nyAt('2027-01-01', '23:59')]) {
      const m = composeYourMonth({ now, timezone: NY, visits, current: null })
      expect(m?.countLine).toBeNull()
      expect(m?.rows.map((r) => r.stamp)).toEqual(['Dec 5', null, 'Dec 18'])
    }
  })

  it('uses the member’s zone for the window', () => {
    const now = nyAt('2026-12-26', '00:30')
    expect(composeYourMonth({ now, timezone: NY, visits, current: null })?.countLine).toBeNull()
    expect(composeYourMonth({ now, timezone: LA, visits, current: null })?.countLine).toBe('2 picks tried this month.')
  })
})

describe('R5: at most five rows, one stamp each', () => {
  // Seven weeks of tried picks, all tapped this December (a member catching up).
  const seven = ['2026-W46', '2026-W47', '2026-W48', '2026-W49', '2026-W50', '2026-W51', '2026-W52'].map((w, i) =>
    visit({ pickWeek: w, tappedAt: `2026-12-${String(10 + i).padStart(2, '0')}T17:00:00Z` })
  )

  it('never shows more than five rows, or seven stamps', () => {
    const m = composeYourMonth({ now: nyAt('2026-12-24', '10:00'), timezone: NY, visits: seven, current: null })!
    expect(MONTH_ROWS).toBe(5)
    expect(m.rows).toHaveLength(5)
    expect(m.rows.filter((r) => r.stamp).length).toBeLessThan(7)
    const html = renderToStaticMarkup(createElement(YourMonth, { record: m }))
    expect(html.match(/data-stamped="true"/g)?.length).toBe(5)
    expect(html.match(/data-testid="been-there"/g)?.length).toBe(5)
  })

  it('lets untried picks give way first', () => {
    const mixed = [
      ...['2026-W45', '2026-W46'].map((w) => visit({ pickWeek: w, tappedAt: '2026-12-02T17:00:00Z' })),
      ...['2026-W49', '2026-W50', '2026-W51', '2026-W52'].map((w) => visit({ pickWeek: w })),
    ]
    const m = composeYourMonth({ now: nyAt('2026-12-24', '10:00'), timezone: NY, visits: mixed, current: null })!
    expect(m.rows).toHaveLength(5)
    expect(m.rows.filter((r) => r.stamp)).toHaveLength(2)
    expect(m.rows.map((r) => r.pickWeek)).not.toContain('2026-W49')
  })

  it('keeps one row a week, the tried one first', () => {
    const a = visit({ pickWeek: '2026-W51', listingId: 'a', pickedAt: '2026-12-17T15:00:00Z' })
    const b = visit({ pickWeek: '2026-W51', listingId: 'b', pickedAt: '2026-12-18T15:00:00Z', tappedAt: '2026-12-19T15:00:00Z' })
    const m = composeYourMonth({ now: nyAt('2026-12-20', '10:00'), timezone: NY, visits: [a, b], current: null })!
    expect(m.rows).toHaveLength(1)
    expect(m.rows[0]!.listingId).toBe('b')
  })

  it('stays at one row when the pick changes mid-week, and a stamp stays with its own place (473)', () => {
    const now = nyAt('2026-12-20', '10:00')
    const old = visit({ pickWeek: '2026-W51', listingId: 'old' })
    const current = visit({ pickWeek: '2026-W51', listingId: 'new', pickedAt: '2026-12-20T15:00:00Z' })
    const rows = (visits: PickVisit[]) => composeYourMonth({ now, timezone: NY, visits, current })!.rows
    expect(rows([old])).toEqual([expect.objectContaining({ listingId: 'new', stamp: null })])
    const tried = { ...old, tappedAt: '2026-12-19T15:00:00Z' }
    expect(rows([tried])).toEqual([expect.objectContaining({ listingId: 'old', stamp: expect.any(String) })])
  })

  it('shows this week’s pick as the page shows it, before it is kept', () => {
    const current = visit({ pickWeek: '2026-W51', listingId: 'now' })
    const m = composeYourMonth({ now: nyAt('2026-12-20', '10:00'), timezone: NY, visits: [], current })!
    expect(m.rows).toEqual([expect.objectContaining({ listingId: 'now', stamp: null, pickLine: 'Your Pick, Dec 17' })])
    expect(m.countLine).toBeNull()
  })
})

describe('the dates and words', () => {
  it('dates a pick by the Thursday its week began', () => {
    expect(pickDateOf('2026-W49')).toBe('2026-12-03')
    expect(pickDateOf('2026-W51')).toBe('2026-12-17')
    expect(pickDateOf('2026-W53')).toBe('2026-12-31')
    expect(pickDateOf('2027-W01')).toBe('2027-01-07')
    // The page's own pick week (386) lands on that Thursday, in any zone.
    expect(pickDateOf(pickWeekOf(nyAt('2026-12-17', '00:01'), NY))).toBe('2026-12-17')
    expect(pickDateOf(pickWeekOf(nyAt('2026-12-23', '23:59'), NY))).toBe('2026-12-17')
    expect(pickDateOf(pickWeekOf(new Date('2027-01-01T02:00:00Z'), LA))).toBe('2026-12-31')
  })

  it('writes dates month first', () => {
    expect(monthDay('2026-12-03')).toBe('Dec 3')
    expect(monthDay('2027-01-12')).toBe('Jan 12')
  })

  it('counts plainly: no bar, no percentage, no "of", nothing for none', () => {
    expect(countLine(1)).toBe('1 pick tried this month.')
    expect(countLine(3)).toBe('3 picks tried this month.')
    expect(countLine(0)).toBeNull()
    for (const n of [1, 2, 5]) expect(countLine(n)).not.toMatch(/%|\bof\b|\//)
  })

  it('starts after the member’s first Thursday', () => {
    const now = nyAt('2026-12-20', '10:00') // pick week began Thu 17 Dec
    expect(hasStarted('2026-12-16T23:00:00-05:00', now, NY)).toBe(true)
    expect(hasStarted('2026-12-17T00:30:00-05:00', now, NY)).toBe(false)
    expect(hasStarted(null, now, NY)).toBe(false)
  })
})

describe('Your {Month} on the page', () => {
  const record = composeYourMonth({
    now: nyAt('2026-12-20', '10:00'),
    timezone: NY,
    visits: [
      visit({ pickWeek: '2026-W49', name: 'Sable & Steam', tappedAt: '2026-12-12T17:00:00Z' }),
      visit({ pickWeek: '2026-W50', name: 'Crown & Coil' }),
    ],
    current: null,
  })
  const html = renderToStaticMarkup(createElement(YourMonth, { record }))

  it('heads it Your December, Private to You, with a real h2', () => {
    expect(html).toMatch(/<h2 id="your-month"[^>]*>Your December<\/h2>/)
    expect(html).toContain('Private to You')
  })

  it('shows the stamp, the ask, the pick dates and the plain count', () => {
    expect(html).toContain('Been There · Dec 12')
    expect(html).toContain('Been There?')
    expect(html).toContain('Your Pick, Dec 3')
    expect(html).toContain('Your Pick, Dec 10')
    expect(html).toContain('1 pick tried this month.')
    expect(html).not.toMatch(/role="progressbar"|%/)
  })

  it('names each stamp button for its place, with its state (D4)', () => {
    expect(html).toContain('aria-label="Been There, Sable &amp; Steam, Dec 12"')
    expect(html).toContain('aria-pressed="true"')
    expect(html).toContain('aria-label="Been There, Crown &amp; Coil"')
    expect(html).toContain('aria-pressed="false"')
  })

  it('renders stamps still on load (R6)', () => {
    expect(html).not.toContain('blacq-stamp-in')
  })

  it('announces nothing on load (D4: a new stamp once, on the tap)', () => {
    const live = html.match(/<span aria-live="polite" class="sr-only">([^<]*)<\/span>/g) ?? []
    expect(live.length).toBeGreaterThan(0)
    for (const l of live) expect(l).toMatch(/sr-only"><\/span>$/)
  })

  it('renders nothing with no record', () => {
    expect(renderToStaticMarkup(createElement(YourMonth, { record: null }))).toBe('')
  })

  it('says "Been There" on the hero and "Been There?" on the record', () => {
    const hero = renderToStaticMarkup(createElement(BeenThere, { listingId: 'x', name: 'Kiln & Clay Studio', pickWeek: '2026-W51', stamp: null }))
    expect(hero).toContain('>Been There</button>'.replace('</button>', ''))
    expect(hero).not.toContain('Been There?')
  })
})

describe('the Progress and Stamps switch (D4)', () => {
  it('is a real switch, named for what it shows, on by default', () => {
    const html = renderToStaticMarkup(createElement(PrivacyCard, { initialOn: true }))
    expect(html).toContain('role="switch"')
    expect(html).toContain('aria-checked="true"')
    expect(html).toContain('Progress and Stamps')
    expect(html).toContain('min-h-12')
    expect(html).not.toMatch(/Hide/)
  })

  it('reads off as off', () => {
    const html = renderToStaticMarkup(createElement(PrivacyCard, { initialOn: false }))
    expect(html).toContain('aria-checked="false"')
  })
})

const ROOT = path.resolve(__dirname, '..')
const G1_FILES = [
  'lib/account/quietWindow.ts',
  'lib/account/yourMonth.ts',
  'lib/account/yourMonthData.ts',
  'lib/actions/account/beenThere.ts',
  'lib/actions/account/updateShowProgress.ts',
  'components/account/refresh/member/BeenThere.tsx',
  'components/account/refresh/member/YourMonth.tsx',
]
const read = (f: string) => readFileSync(path.join(ROOT, f), 'utf8')

describe('R2: G1 sends nothing and queues nothing', () => {
  it('imports no send, email, push or queue code', () => {
    for (const f of G1_FILES) {
      const imports = [...read(f).matchAll(/from '([^']+)'/g)].map((m) => m[1]!)
      for (const i of imports) {
        expect(i, `${f} imports ${i}`).not.toMatch(/email|resend|notify\/(send|notifyJob|weeklyJob|offer|businessReplied)|push|queue|cron|inngest/i)
      }
    }
  })

  it('writes no notification rows', () => {
    for (const f of G1_FILES) expect(read(f), f).not.toMatch(/from\('(notification|notifications|notify_|email_)/)
  })
})

describe('R7: no holiday content, no red or green', () => {
  it('names no holiday and uses no red or green', () => {
    for (const f of G1_FILES) {
      // Comments may name the rule; the words people see may not.
      const code = read(f)
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '')
      expect(code, f).not.toMatch(/kwanzaa|christmas|holiday|season|festive|umoja|kujichagulia|ujima|ujamaa|nia\b|kuumba|imani|habari gani/i)
      expect(code, f).not.toMatch(/\b(text|bg|border|fill|stroke|ring)-(red|green|emerald|rose|lime)-/)
    }
  })
})

describe('placement (founder 12-23, 474): after Plan Your Day', () => {
  it('has its own block on both pages, and the finds no longer hold it', () => {
    const src = read('components/account/refresh/member/RefreshMemberHome.tsx')
    const finds = src.slice(src.indexOf('export async function FindsIsland'), src.indexOf('export async function YourMonthIsland'))
    expect(finds).not.toMatch(/<YourMonth/)
    expect(finds).toContain('keepPick(') // the weekly pick is still kept with the finds
    expect(src.match(/<YourMonth /g)).toHaveLength(1)
    for (const page of [src, read('components/account/refresh/owner/RefreshOwnerHome.tsx')]) {
      expect(page.match(/<YourMonthIsland /g)).toHaveLength(1)
      expect(page.indexOf('<YourMonthIsland ')).toBeGreaterThan(page.indexOf('<PlanDayIsland '))
    }
  })
})
