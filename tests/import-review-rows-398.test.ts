// Ticket 398: review rows and saves for what the full-fill import found.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { SiteFindings } from '@/lib/import/read-site'
import { EMPTY_SITE_FILL, type SiteFill } from '@/lib/ai/siteFill'
import {
  faqRoom,
  pairsFor,
  photoChoices,
  rowsOfKind,
  type ImportOptions,
  type PageNow,
} from '@/lib/import/ownerImport'
import { DRAFTED_NOTE, fillRows, fullImportRows, withFillFindings } from '@/lib/import/fillRows'
import { importPercents, type ChecklistArgs } from '@/lib/import/importMeter'
import { fillFoundCounts } from '@/lib/import/importEvents'
import { ANALYTICS_EVENTS, SERVER_ONLY_EVENTS } from '@/lib/analytics/constants'

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')

function findings(over: Partial<SiteFindings> = {}): SiteFindings {
  return {
    sourceHost: 'glowsalon.com',
    isLinkInBio: false,
    name: 'Glow Salon',
    nameOptions: [],
    about: null,
    phones: [],
    emails: [],
    address: null,
    hours: null,
    socials: {},
    website: 'https://glowsalon.com',
    photos: [],
    suggestedLogo: null,
    suggestedCover: null,
    siteText: null,
    ...over,
  }
}

const NOW: PageNow = {
  name: 'Glow Salon',
  description: null,
  phone: null,
  email: null,
  websiteUrl: null,
  addressLine1: null,
  state: null,
  zip: null,
  hours: null,
  socials: { instagram: null, facebook: null, twitter: null, tiktok: null, linkedin: null, youtube: null },
  locationLabel: 'Atlanta, GA',
}

const PAID: ImportOptions = { aboutLimit: null, socialsAllowed: true, hasHours: true, hasFacts: true, faqRoom: null }
const FREE: ImportOptions = {
  aboutLimit: 300,
  socialsAllowed: false,
  hasHours: true,
  hasFacts: true,
  faqRoom: 0,
  faqNone: true,
}

const FILL: SiteFill = {
  ...EMPTY_SITE_FILL,
  source: 'ai',
  services: [
    { name: 'Silk Press', description: 'Wash, blow-dry and press.', priceDisplay: '$85' },
    { name: 'Trim', description: null, priceDisplay: null },
  ],
  faqs: [
    { question: 'Do you take walk-ins?', answer: 'Yes, most weekdays.' },
    { question: 'Is there parking?', answer: 'Free lot behind the shop.' },
  ],
  tagline: 'Healthy hair, done right',
  foundedYear: 2015,
  priceRange: '$$',
  searchTitle: 'Glow Salon · Atlanta Hair Salon',
  searchDescription: 'Silk presses, cuts and color in West Midtown.',
  mainButton: { type: 'book', url: 'https://glowsalon.square.site/book', host: 'glowsalon.square.site' },
}

const keys = (rows: { key: string }[]) => rows.map((r) => r.key)

describe('fillRows', () => {
  it('offers one row per field the fill found, services and questions each on their own', () => {
    const rows = fillRows(findings(), FILL, NOW, PAID)
    expect(keys(rows)).toEqual([
      'tagline',
      'button',
      'founded',
      'price',
      'service:0',
      'service:1',
      'faq:0',
      'faq:1',
      'search-title',
      'search-description',
    ])
    expect(rows.every((r) => r.defaultChecked)).toBe(true)
  })

  it('saves each row the way its card does', () => {
    const rows = fillRows(findings(), FILL, NOW, PAID)
    const all = new Set(keys(rows))
    expect(pairsFor(rows, all)).toEqual([
      ['tagline', 'Healthy hair, done right'],
      ['founded_year', '2015'],
      ['price_range', '$$'],
      ['meta_title', 'Glow Salon · Atlanta Hair Salon'],
      ['meta_description', 'Silk presses, cuts and color in West Midtown.'],
    ])
    expect(rowsOfKind(rows, all, 'button').map((r) => r.pairs)).toEqual([
      [
        ['cta_type', 'book'],
        ['cta_url', 'https://glowsalon.square.site/book'],
      ],
    ])
    expect(rowsOfKind(rows, all, 'service').map((r) => r.pairs)).toEqual([
      [
        ['name', 'Silk Press'],
        ['description', 'Wash, blow-dry and press.'],
        ['price_display', '$85'],
      ],
      [
        ['name', 'Trim'],
        ['description', ''],
        ['price_display', ''],
      ],
    ])
    expect(rowsOfKind(rows, all, 'faq')[0]?.pairs).toEqual([
      ['question', 'Do you take walk-ins?'],
      ['answer', 'Yes, most weekdays.'],
    ])
  })

  it('lands each row in its card', () => {
    const cards = Object.fromEntries(fillRows(findings(), FILL, NOW, PAID).map((r) => [r.key, r.card]))
    expect(cards).toMatchObject({
      tagline: 'basics',
      button: 'main-button',
      founded: 'facts',
      price: 'facts',
      'service:0': 'services',
      'faq:0': 'faq',
      'search-title': 'google',
    })
  })

  it('says which rows were drafted', () => {
    const rows = fillRows(findings(), FILL, NOW, PAID)
    const note = (k: string) => rows.find((r) => r.key === k)?.note
    expect(note('tagline')).toBe(DRAFTED_NOTE)
    expect(note('service:0')).toBe(DRAFTED_NOTE)
    // A bare name and price is the site's own words.
    expect(note('service:1')).toBeNull()
    expect(note('button')).toBe('From the glowsalon.square.site link on your site.')
  })

  it('starts a field the page already has unticked, and skips what it already says', () => {
    const now: PageNow = {
      ...NOW,
      tagline: 'Hair for everyone',
      foundedYear: 2015,
      metaTitle: 'glow salon · atlanta hair salon',
      ctaType: 'book',
      ctaUrl: 'https://glowsalon.square.site/book',
      serviceNames: ['silk press'],
      faqQuestions: ['Is there parking?'],
    }
    const rows = fillRows(findings(), FILL, now, PAID)
    expect(keys(rows)).toEqual(['tagline', 'price', 'service:1', 'faq:0', 'search-description'])
    expect(rows.find((r) => r.key === 'tagline')).toMatchObject({ defaultChecked: false, current: 'Hair for everyone' })
  })

  it('leaves out founded and price on a creator page', () => {
    const rows = fillRows(findings(), FILL, NOW, { ...PAID, hasFacts: false })
    expect(keys(rows)).not.toContain('founded')
    expect(keys(rows)).not.toContain('price')
  })

  it('locks questions past the plan’s room', () => {
    const rows = fillRows(findings(), FILL, NOW, { ...PAID, faqRoom: 1 })
    const faq = rows.filter((r) => r.kind === 'faq')
    expect(faq.map((r) => r.locked)).toEqual([null, 'Your plan’s questions are full.'])
    expect(faq.map((r) => r.defaultChecked)).toEqual([true, false])
    // A locked row is never sent.
    expect(rowsOfKind(rows, new Set(keys(rows)), 'faq')).toHaveLength(1)
  })

  it('locks every question on Free and says Starter has them', () => {
    const faq = fillRows(findings(), FILL, NOW, FREE).filter((r) => r.kind === 'faq')
    expect(faq.map((r) => r.locked)).toEqual(['Questions come with Starter.', 'Questions come with Starter.'])
  })

  it('works out the room from the plan', () => {
    expect(faqRoom(null, 9)).toBeNull()
    expect(faqRoom(5, 2)).toBe(3)
    expect(faqRoom(5, 7)).toBe(0)
    expect(faqRoom(0, 0)).toBe(0)
  })

  it('offers the site’s logo as the logo on a page with none', () => {
    const f = findings({
      suggestedLogo: 'https://glowsalon.com/logo.png',
      photos: [
        { url: 'https://glowsalon.com/logo.png', alt: null, kind: 'logo', width: null },
        { url: 'https://glowsalon.com/chair.jpg', alt: null, kind: 'photo', width: 1600 },
      ] as SiteFindings['photos'],
    })
    const rows = fillRows(f, null, NOW, PAID)
    expect(rows).toEqual([
      expect.objectContaining({
        key: 'logo',
        kind: 'logo',
        card: 'photos',
        imageUrl: 'https://glowsalon.com/logo.png',
        found: 'Your logo from glowsalon.com',
        defaultChecked: true,
      }),
    ])
    // ...and not again as a photo.
    expect(photoChoices(f, 'https://glowsalon.com/logo.png').map((p) => p.url)).toEqual([
      'https://glowsalon.com/chair.jpg',
    ])
    expect(fillRows(f, null, { ...NOW, hasLogo: true }, PAID)).toEqual([])
    expect(fillRows(findings({ suggestedLogo: 'http://glowsalon.com/logo.png' }), null, NOW, PAID)).toEqual([])
  })
})

describe('fullImportRows', () => {
  it('fills hours and About from the fill only where the site tagged none', () => {
    const week = { monday: { open: '09:00', close: '17:00', closed: false } } as unknown as SiteFill['hours']
    const fill = { ...FILL, hours: week, about: 'Drafted about.' }
    expect(withFillFindings(findings({ about: 'Our own words.' }), fill).about).toBe('Our own words.')
    expect(withFillFindings(findings(), fill)).toMatchObject({ about: 'Drafted about.', hours: week })
    expect(withFillFindings(findings(), null)).toEqual(findings())
  })

  it('marks a drafted About and trims it to the plan', () => {
    const long = 'We press, cut and color. '.repeat(30).trim()
    const rows = fullImportRows(findings(), { ...FILL, about: long }, NOW, FREE)
    const about = rows.find((r) => r.key === 'about')
    expect(about?.note).toContain(DRAFTED_NOTE)
    const sent = pairsFor(rows, new Set(['about'])).find(([k]) => k === 'description')?.[1] ?? ''
    expect(sent.length).toBeLessThanOrEqual(300)
  })

  it('keeps the tagged rows first, then the fill’s', () => {
    const rows = fullImportRows(findings({ phones: ['(404) 555-0100'] }), FILL, NOW, PAID)
    expect(keys(rows).slice(0, 3)).toEqual(['phone', 'website', 'tagline'])
  })
})

describe('importPercents', () => {
  const listing = {
    tagline: null,
    meta_title: null,
    meta_description: null,
    cover_image_path: null,
    logo_path: null,
    entity_type: 'business',
  }
  const args: ChecklistArgs = [listing, null, 0, 0, 0, 'starter', null]

  it('scores the page as it would be after the picks', () => {
    const rows = fullImportRows(findings({ suggestedLogo: 'https://glowsalon.com/logo.png' }), FILL, NOW, PAID)
    const all = new Set(keys(rows))
    const { before, after } = importPercents(args, { rows, ticked: all, photos: 4, cover: true })
    expect(after).toBeGreaterThan(before)
    const none = importPercents(args, { rows, ticked: new Set(), photos: 0, cover: false })
    expect(none.after).toBe(none.before)
  })

  it('counts each kind of pick', () => {
    const rows = fullImportRows(findings({ suggestedLogo: 'https://glowsalon.com/logo.png' }), FILL, NOW, PAID)
    const only = (k: string) => importPercents(args, { rows, ticked: new Set([k]), photos: 0, cover: false })
    for (const k of ['tagline', 'button', 'service:0', 'logo', 'search-title', 'price']) {
      const { before, after } = only(k)
      expect(after, k).toBeGreaterThan(before)
    }
  })
})

describe('events', () => {
  it('counts what the fill found, never its text', () => {
    expect(fillFoundCounts(FILL)).toEqual({ found_services: 2, found_faqs: 2, found_fields: 6, found_ai: 1 })
    expect(fillFoundCounts(null)).toEqual({ found_services: 0, found_faqs: 0, found_fields: 0, found_ai: 0 })
  })

  it('sends what was saved from the browser, as counts', () => {
    expect(ANALYTICS_EVENTS.SITE_IMPORT_SAVED).toBe('site_import_saved')
    expect(Object.values(SERVER_ONLY_EVENTS)).not.toContain('site_import_saved')
    const sheet = read('components/listings/finish/SiteImport.tsx')
    expect(sheet).toContain('trackImportSaved(surface, listingId, {')
  })
})

describe('wiring', () => {
  const sheet = read('components/listings/finish/SiteImport.tsx')
  const action = read('lib/actions/dashboard/siteImport.ts')

  it('uses the full rows only when the read says so', () => {
    expect(action).toContain('return { ok: true, findings: result.findings, fill, fullFill: true }')
    expect(sheet).toContain('fullImportRows(result.findings, result.fill ?? null, now, options)')
  })

  it('saves each kind through its card’s action', () => {
    expect(sheet).toContain("rowsOfKind(rows, ticked, 'button')")
    expect(sheet).toContain('await updateCtaAction(null, fd)')
    expect(sheet).toContain('await addServiceAction(null, formOf(listingId, r))')
    expect(sheet).toContain('await addListingFaqAction(null, formOf(listingId, r))')
    expect(sheet).toContain('...(i === logoAt ? { logoUrl } : {})')
  })

  it('asks for the owner’s say-so on the logo too', () => {
    expect(sheet).toContain('const needsRights = photos.length > 0 || logoUrl !== null')
    expect(sheet).toContain('if (needsRights && !rights)')
  })

  it('shows the meter only with the full fill on', () => {
    expect(sheet).toContain('fullFill && meterArgs')
    expect(sheet).toContain('Takes Your Page from {meter.before}% to {meter.after}%')
  })

  it('sets the logo on the server only on a page with none, outside the photo count', () => {
    expect(action).toContain("const wantLogo = typeof input.logoUrl === 'string' && !listing.logo_path")
    expect(action).toContain("picks.push({ url: input.logoUrl, role: 'logo' })")
    expect(action).toContain(".update({ logo_path: logo.path })")
    expect(action).toContain(".is('logo_path', null)")
    // A logo never becomes the cover.
    expect(action).toContain("p.ok && p.role === 'gallery' && p.url === input.coverUrl")
  })

  it('refreshes the cards a full import saves to', () => {
    const view = read('components/listings/PageFinishView.tsx')
    for (const k of ['facts', 'main-button', 'services', 'faq', 'photos']) {
      expect(view, k).toMatch(new RegExp(`key=\\{\`${k}-\\$\\{mounts`))
    }
    expect(view).toContain('meterArgs={checklistArgs}')
  })
})
