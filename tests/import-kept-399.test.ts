// Ticket 399: Kept for After Upgrade.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { SiteFindings } from '@/lib/import/read-site'
import { EMPTY_SITE_FILL, type SiteFill } from '@/lib/ai/siteFill'
import { importRows, withAboutDraft, type ImportOptions, type PageNow } from '@/lib/import/ownerImport'
import { fullImportRows } from '@/lib/import/fillRows'
import {
  aboutStillShort,
  cleanHeldItem,
  heldAddable,
  heldContentPairs,
  heldFromReview,
  heldSummary,
  MAX_HELD_PHOTOS,
  type HeldAllowance,
  type HeldRow,
} from '@/lib/import/held'

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')

const LONG_ABOUT = `${'We press, trim and colour natural hair. '.repeat(12)}Book any day.`

function findings(over: Partial<SiteFindings> = {}): SiteFindings {
  return {
    sourceHost: 'glowsalon.com',
    isLinkInBio: false,
    name: 'Glow Salon',
    nameOptions: [],
    about: LONG_ABOUT,
    phones: [],
    emails: [],
    address: null,
    hours: null,
    socials: { instagram: 'https://instagram.com/glow', tiktok: 'https://tiktok.com/@glow' },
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

const FREE: ImportOptions = { aboutLimit: 300, socialsAllowed: false, hasHours: true, hasFacts: true, faqRoom: 0, faqNone: true }
const GROWTH: ImportOptions = { aboutLimit: null, socialsAllowed: true, hasHours: true, hasFacts: true, faqRoom: null }

const FILL: SiteFill = {
  ...EMPTY_SITE_FILL,
  source: 'ai',
  faqs: [
    { question: 'Do you take walk-ins?', answer: 'Yes, most weekdays.' },
    { question: 'Is there parking?', answer: 'Free lot behind the shop.' },
  ],
}

const photo = (i: number) => ({ url: `https://glowsalon.com/p${i}.jpg`, alt: `Chair ${i}` })
const CHOICES = Array.from({ length: 12 }, (_, i) => photo(i))

function freeReview() {
  const rows = fullImportRows(findings(), FILL, NOW, FREE)
  const ticked = new Set(rows.filter((r) => r.defaultChecked).map((r) => r.key))
  return { rows, ticked }
}

describe('heldFromReview', () => {
  it('keeps what a Free plan can’t show: socials, questions, the whole About and photos past the room', () => {
    const { rows, ticked } = freeReview()
    const held = heldFromReview({
      rows,
      ticked,
      photos: { choices: CHOICES, picked: CHOICES.slice(0, 3).map((p) => p.url), room: 3, limit: 3, nextLimit: 10 },
      upgradeTo: 'Starter',
    })
    const kinds = (k: string) => held.filter((h) => h.kind === k)
    expect(kinds('social').map((h) => h.payload)).toEqual([
      { network: 'instagram', url: 'https://instagram.com/glow' },
      { network: 'tiktok', url: 'https://tiktok.com/@glow' },
    ])
    expect(kinds('faq').map((h) => h.payload.question)).toEqual(['Do you take walk-ins?', 'Is there parking?'])
    expect(kinds('about_full')[0]?.payload.text).toBe(LONG_ABOUT)
    // Starter adds 7 photos (10 - 3), so 7 of the 9 left are kept, in order.
    expect(kinds('photo').map((h) => h.key)).toEqual(CHOICES.slice(3, 10).map((p) => p.url))
    expect(heldSummary(held)).toBe('7 Photos, 2 Social Links, 2 Questions and Your Full About')
  })

  it('keeps nothing when the plan has room for all of it', () => {
    const rows = fullImportRows(findings(), FILL, NOW, GROWTH)
    const ticked = new Set(rows.filter((r) => r.defaultChecked).map((r) => r.key))
    expect(rows.every((r) => r.locked === null)).toBe(true)
    expect(
      heldFromReview({
        rows,
        ticked,
        photos: { choices: CHOICES, picked: [], room: 13, limit: 25, nextLimit: 50 },
        upgradeTo: 'Premium',
      })
    ).toEqual([])
  })

  it('keeps nothing when no upgrade can be bought', () => {
    const { rows, ticked } = freeReview()
    expect(heldFromReview({ rows, ticked, photos: null, upgradeTo: null })).toEqual([])
  })

  it('keeps no photos when the upgrade doesn’t raise the cap, and caps the rest', () => {
    const { rows, ticked } = freeReview()
    const same = heldFromReview({
      rows,
      ticked,
      photos: { choices: CHOICES, picked: [], room: 0, limit: 10, nextLimit: 10 },
      upgradeTo: 'Growth',
    })
    expect(same.some((h) => h.kind === 'photo')).toBe(false)
    const many = Array.from({ length: 60 }, (_, i) => photo(i))
    const open = heldFromReview({
      rows,
      ticked,
      photos: { choices: many, picked: [], room: 0, limit: 10, nextLimit: null },
      upgradeTo: 'Growth',
    })
    expect(open.filter((h) => h.kind === 'photo')).toHaveLength(MAX_HELD_PHOTOS)
  })

  it('keeps the whole About only when the owner brings in the shortened one', () => {
    const { rows, ticked } = freeReview()
    ticked.delete('about')
    expect(heldFromReview({ rows, ticked, photos: null, upgradeTo: 'Starter' }).some((h) => h.kind === 'about_full')).toBe(
      false
    )
  })

  it('carries the whole text on a shortened About row, drafted or found', () => {
    const found = importRows(findings(), NOW, FREE).find((r) => r.key === 'about')
    expect(found?.full).toBe(LONG_ABOUT)
    expect(found?.found.length).toBeLessThanOrEqual(300)
    const drafted = withAboutDraft([], LONG_ABOUT, NOW, 300).find((r) => r.key === 'about')
    expect(drafted?.full).toBe(LONG_ABOUT)
    expect(importRows(findings({ about: 'Short and sweet.' }), NOW, FREE).find((r) => r.key === 'about')?.full).toBe(
      undefined
    )
  })
})

const row = (h: Omit<HeldRow, 'id' | 'foundAt'>, i: number): HeldRow => ({ ...h, id: `id-${i}`, foundAt: '2026-12-18' })

function keptOnFree(): HeldRow[] {
  const { rows, ticked } = freeReview()
  return heldFromReview({
    rows,
    ticked,
    photos: { choices: CHOICES, picked: CHOICES.slice(0, 3).map((p) => p.url), room: 3, limit: 3, nextLimit: 10 },
    upgradeTo: 'Starter',
  }).map(row)
}

const SHORT_ABOUT = importRows(findings(), NOW, FREE).find((r) => r.key === 'about')?.found ?? ''

const STILL_FREE: HeldAllowance = {
  socialsAllowed: false,
  faqRoom: 0,
  photoRoom: 0,
  aboutLimit: 300,
  description: SHORT_ABOUT,
  socials: {},
  faqQuestions: [],
}
const NOW_STARTER: HeldAllowance = { ...STILL_FREE, socialsAllowed: true, faqRoom: 5, photoRoom: 7, aboutLimit: null }

describe('heldAddable', () => {
  it('waits on the same plan', () => {
    const split = heldAddable(keptOnFree(), STILL_FREE)
    expect(split.now).toEqual([])
    expect(split.waiting).toHaveLength(keptOnFree().length)
  })

  it('adds everything in one tap after the upgrade', () => {
    const split = heldAddable(keptOnFree(), NOW_STARTER)
    expect(split.waiting).toEqual([])
    expect(heldSummary(split.now)).toBe('7 Photos, 2 Social Links, 2 Questions and Your Full About')
    expect(heldContentPairs(split.now)).toEqual([
      ['social_instagram', 'https://instagram.com/glow'],
      ['social_tiktok', 'https://tiktok.com/@glow'],
      ['description', LONG_ABOUT],
    ])
  })

  it('adds only what the new plan has room for', () => {
    const split = heldAddable(keptOnFree(), { ...NOW_STARTER, faqRoom: 1, photoRoom: 2 })
    expect(split.now.filter((h) => h.kind === 'faq')).toHaveLength(1)
    expect(split.now.filter((h) => h.kind === 'photo')).toHaveLength(2)
    expect(heldSummary(split.waiting)).toBe('5 Photos and 1 Question')
  })

  it('drops what the owner already added another way', () => {
    const split = heldAddable(keptOnFree(), {
      ...NOW_STARTER,
      socials: { instagram: 'https://instagram.com/glowatl' },
      faqQuestions: ['do you take  WALK-INS?'],
      description: 'Our own words now.',
    })
    expect(split.stale.map((h) => h.kind).sort()).toEqual(['about_full', 'faq', 'social'])
  })
})

describe('aboutStillShort', () => {
  it('is true for an empty About or the shortened one, false once the owner rewrote it', () => {
    expect(aboutStillShort(null, LONG_ABOUT)).toBe(true)
    expect(aboutStillShort(SHORT_ABOUT, LONG_ABOUT)).toBe(true)
    expect(aboutStillShort(LONG_ABOUT, LONG_ABOUT)).toBe(false)
    expect(aboutStillShort('Something else.', LONG_ABOUT)).toBe(false)
  })
})

describe('cleanHeldItem', () => {
  it('accepts what heldFromReview makes', () => {
    for (const h of keptOnFree()) expect(cleanHeldItem(h)).toEqual({ kind: h.kind, key: h.key, payload: h.payload })
  })

  it('refuses anything else', () => {
    expect(cleanHeldItem({ kind: 'video', key: 'x', payload: {} })).toBeNull()
    expect(cleanHeldItem({ kind: 'social', key: 'myspace', payload: { network: 'myspace', url: 'https://x.com' } })).toBeNull()
    expect(cleanHeldItem({ kind: 'social', key: 'instagram', payload: { network: 'instagram', url: 'http://x.com' } })).toBeNull()
    expect(cleanHeldItem({ kind: 'photo', key: 'https://a.com/1.jpg', payload: { url: 'https://a.com/2.jpg' } })).toBeNull()
    expect(cleanHeldItem({ kind: 'faq', key: 'q', payload: { question: 'Q', answer: 'x'.repeat(2001) } })).toBeNull()
    expect(cleanHeldItem({ kind: 'about_full', key: 'about', payload: [] })).toBeNull()
    expect(cleanHeldItem('nope')).toBeNull()
  })
})

describe('wiring', () => {
  const sheet = read('components/listings/finish/SiteImport.tsx')
  const card = read('components/listings/finish/KeptFromSite.tsx')
  const actions = read('lib/actions/dashboard/importHeld.ts')
  const loader = read('lib/import/heldServer.ts')
  const edit = read('app/dashboard/pages/[entityId]/edit/page.tsx')
  const view = read('components/listings/PageFinishView.tsx')
  const migration = read('supabase/migrations/20270113000000_import_held.sql')

  it('keeps on save, only with the full fill and an upgrade to offer', () => {
    expect(sheet).toContain('const keeps = fullFill && photoPlan.upgradeTo !== null')
    expect(sheet).toContain('holdImportFindsAction({ listingId, items: held })')
    expect(sheet).toContain('tickedRows.length === 0 && photos.length === 0 && held.length === 0')
  })

  it('adds through the same actions as the cards, then drops what came in', () => {
    expect(card).toContain('updateListingContentAction(null, fd)')
    expect(card).toContain('addListingFaqAction(null, fd)')
    expect(card).toContain('importMySitePhotosAction({')
    expect(card).toContain('rightsConfirmed: rights')
    expect(card).toContain('dropHeldAction({ listingId, ids: done })')
    expect(card).toContain('href="/dashboard/upgrade"')
  })

  it('is behind FEATURE_IMPORT_FULL_FILL and checks the owner', () => {
    expect(actions.match(/if \(!isFeatureEnabled\('importFullFill'\)\) return \{ ok: false \}/g)).toHaveLength(2)
    expect(actions).toContain(".eq('owner_user_id', owner.user.id)")
    expect(actions).toContain('cleanHeldItem')
    expect(edit).toContain("isFeatureEnabled('importFullFill') ? loadHeldFinds(listing.id) : Promise.resolve([])")
    expect(view).toContain("mode === 'edit' && heldFinds.length > 0")
  })

  it('reads as nothing kept when the table isn’t there yet', () => {
    expect(loader).toContain("import 'server-only'")
    expect(loader).toMatch(/if \(error \|\| !data\) return \[\]/)
    expect(loader).toMatch(/catch \{\s+return \[\]/)
  })

  it('locks the table to the page’s owner', () => {
    expect(migration).toContain('ENABLE ROW LEVEL SECURITY')
    expect(migration.match(/owner_user_id = auth\.uid\(\) AND deleted_at IS NULL/g)).toHaveLength(3)
    expect(migration).toContain('REVOKE ALL ON public.import_held FROM anon')
  })

  it('names the brand properly', () => {
    for (const s of [sheet, card]) expect(s).not.toMatch(/(?<!The )BLACQList/)
  })
})
