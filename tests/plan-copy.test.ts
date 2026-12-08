// =============================================================================
// Plan copy matches what each plan delivers (plan-features audit, 2026-10)
// =============================================================================
// PLANS feeds /pricing, /for-business and /dashboard/upgrade. Starter is on
// sale, so every Starter line has to be backed by a gate or a limit in
// lib/stripe/features.ts. These checks pin the numbers in the copy to the
// numbers the code enforces, and keep out the lines the audit cut.
// See docs/blacqlist/design/plan-features-audit-2026-10.md.
// =============================================================================

import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'

import {
  PLANS,
  STARTER_FULL_PAGE_LINE,
  addedLines,
  getPlanMeta,
  planFeatures,
} from '@/lib/stripe/plans'
import {
  activePostLimit,
  aiQuota,
  analyticsHistoryDays,
  extraButtonLimit,
  attributeLimit,
  canAccess,
  descriptionCharLimit,
  eventLimit,
  faqLimit,
  jobLimit,
  locationLimit,
  photoLimit,
  productLimit,
  videoLimit,
} from '@/lib/stripe/features'

const allLines = PLANS.flatMap((p) => [p.tagline, ...p.features])

describe('PLANS copy', () => {
  it('has no em dashes', () => {
    for (const line of allLines) expect(line).not.toContain('—')
  })

  it('drops the lines the audit cut', () => {
    for (const line of allLines) {
      expect(line).not.toMatch(/\$299/)
      expect(line).not.toMatch(/exclusiv/i)
      expect(line).not.toMatch(/powered by/i)
      expect(line).not.toMatch(/homepage/i)
    }
  })

  it('has no tagline that promises owning or locking a category', () => {
    for (const plan of PLANS) expect(plan.tagline).not.toMatch(/own the|category/i)
  })

  it('does not sell Verified: it is on Free', () => {
    expect(getPlanMeta('free').features).toContain('Claim it and get Verified, free')
    for (const slug of ['starter', 'growth', 'premium'] as const) {
      for (const line of getPlanMeta(slug).features) expect(line).not.toMatch(/verified/i)
    }
  })
})

describe('AI lines match the AI quota', () => {
  it('Free has no AI line, since its quota is 0', () => {
    expect(aiQuota('free')).toBe(0)
    for (const line of getPlanMeta('free').features) expect(line).not.toMatch(/\bAI\b/)
  })

  // Ticket 242 (founder, 2026-11-21): the line says what AI helps with; the
  // number sits in the card's small print.
  // Ticket 338: on Starter the full page leads, so its AI line comes second.
  const aiAt = (slug: 'starter' | 'growth' | 'premium') => (slug === 'starter' ? 2 : 1)

  it('each paid plan lists the jobs AI helps with, right after "Everything in" (Starter: after the full page)', () => {
    for (const slug of ['starter', 'growth', 'premium'] as const) {
      const features = getPlanMeta(slug).features
      expect(features[0]).toMatch(/^Everything in /)
      expect(features[aiAt(slug)]).toMatch(/\bAI help\b/)
      expect(features[aiAt(slug)]).not.toMatch(/\d/)
    }
    expect(getPlanMeta('starter').features[2]).toBe(
      'AI help with your page text, Instagram captions, review replies, and promotions, plus a monthly read of your numbers'
    )
    expect(getPlanMeta('growth').features[1]).toBe(
      'AI help with product, service, event, and job descriptions too'
    )
    expect(getPlanMeta('premium').features[1]).toBe('The most AI help of any plan')
  })

  it('the small print names the quota per page, from aiQuota', () => {
    expect(getPlanMeta('free').finePrint).toBeUndefined()
    expect(getPlanMeta('starter').finePrint).toBe(
      `AI help up to ${aiQuota('starter')} times a month per page.`
    )
    expect(getPlanMeta('growth').finePrint).toBe(
      `AI help up to ${aiQuota('growth')} times a month per page (Starter has ${aiQuota('starter')}).`
    )
    expect(getPlanMeta('premium').finePrint).toBe(
      `AI help up to ${aiQuota('premium')} times a month per page (Growth has ${aiQuota('growth')}).`
    )
  })

  it('never says "drafts" or names the helper', () => {
    for (const slug of ['free', 'starter', 'growth', 'premium'] as const) {
      const meta = getPlanMeta(slug)
      for (const line of [...meta.features, meta.finePrint ?? '']) {
        expect(line).not.toMatch(/drafts?\b/i)
        expect(line).not.toMatch(/\bCue\b/)
      }
    }
  })
})

describe('Free copy matches the Free limits', () => {
  const free = getPlanMeta('free').features

  it('states the enforced numbers', () => {
    expect(photoLimit('free')).toBe(3)
    expect(free).toContain('Up to 3 photos')
    expect(descriptionCharLimit('free')).toBe(300)
    expect(free).toContain('A short description (up to 300 characters)')
    expect(attributeLimit('free')).toBe(3)
    expect(free.some((l) => l.startsWith('Up to 3 details customers filter by'))).toBe(true)
  })
})

describe('Starter copy matches the Starter gates and limits', () => {
  const starter = getPlanMeta('starter').features

  it('every Starter extra is gated off Free and open on Starter', () => {
    for (const feature of [
      'listing_video',
      'faqs',
      'social_links',
      'review_response',
      'analytics',
      'chapters_layout',
      'map_logo_pin',
    ] as const) {
      expect(canAccess('free', feature)).toBe(false)
      expect(canAccess('starter', feature)).toBe(true)
    }
  })

  it('states the enforced numbers', () => {
    expect(photoLimit('starter')).toBe(10)
    expect(starter).toContain('Up to 10 photos (Free has 3)')
    // Ticket 325 (founder pick 4A): the full page, with a look the owner picks.
    expect(starter).toContain('The full customizable page, in the look you choose')
    expect(canAccess('starter', 'choose_page_look')).toBe(true)
    expect(canAccess('free', 'choose_page_look')).toBe(false)
    expect(starter).toContain('Your logo as your map pin, once your page is claimed')
    expect(videoLimit('starter')).toBe(1)
    expect(starter).toContain('A video on your page, your own upload or a link')
    // Ticket 233: priced menus on Starter; the Shop (storefront) stays Growth+.
    expect(canAccess('starter', 'service_menu_pricing')).toBe(true)
    expect(starter).toContain('Your menu or service list, with prices')
    expect(canAccess('starter', 'storefront')).toBe(false)
    expect(descriptionCharLimit('starter')).toBeNull()
    expect(starter).toContain('Your full story, with no length limit')
    expect(attributeLimit('starter')).toBe(10)
    expect(starter).toContain('Up to 10 details customers filter by (Free has 3)')
    expect(faqLimit('starter')).toBe(5)
    expect(starter).toContain('A common questions section (up to 5)')
    expect(activePostLimit('free')).toBe(0)
    expect(activePostLimit('starter')).toBe(1)
    expect(starter).toContain(
      'Promote a sale, event, or news at the top of your page, 1 post at a time'
    )
    expect(extraButtonLimit('free')).toBe(0)
    expect(extraButtonLimit('starter')).toBe(1)
    expect(starter).toContain('1 extra CTA button on your page')
  })
})

// Growth goes on sale on its own (ticket 143); Premium is not for sale and its
// bullets do not render, but its list still has to be true for the day it opens.
describe('Growth and Premium lists match their limits', () => {
  it('Growth', () => {
    const growth = getPlanMeta('growth').features
    expect(photoLimit('growth')).toBe(25)
    expect(growth).toContain('Up to 25 photos (Starter has 10)')
    expect(videoLimit('growth')).toBe(3)
    expect(growth).toContain('Up to 3 videos (Starter has 1)')
    expect(faqLimit('growth')).toBeNull()
    expect(attributeLimit('growth')).toBeNull()
    expect(growth).toContain('No limit on common questions or details customers filter by')
    expect(productLimit('growth')).toBe(25)
    expect(eventLimit('growth')).toBe(3)
    expect(jobLimit('growth')).toBe(1)
    expect(activePostLimit('growth')).toBe(3)
    expect(growth).toContain('Up to 3 promotions running at a time (Starter has 1)')
    expect(extraButtonLimit('growth')).toBe(2)
    expect(growth).toContain('Up to 2 extra CTA buttons on your page (Starter has 1)')
    expect(analyticsHistoryDays('starter')).toBe(30)
    expect(analyticsHistoryDays('growth')).toBeGreaterThanOrEqual(365)
    // Ticket 241: the line names what advanced analytics shows today.
    // Storefront item numbers stay off it while the marketplace is closed.
    expect(canAccess('growth', 'analytics_advanced')).toBe(true)
    expect(canAccess('starter', 'analytics_advanced')).toBe(false)
    expect(growth).toContain(
      'Advanced analytics: 12 months (Starter has 30 days), each number compared with the period before, and numbers for your events and jobs'
    )
    expect(growth.join(' ')).not.toMatch(/storefront (item )?numbers|product numbers/i)
  })

  // Founder 2026-10-28 (ticket 143): these came off because nothing works
  // behind them yet. Put a line back only with the feature that makes it true.
  it('Growth does not promise search terms, team members or 1-day support', () => {
    const growth = getPlanMeta('growth').features
    expect(growth).toHaveLength(12)
    expect(growth).toContain(
      'Upgrade up to 2 business pages, like a second location (Starter has 1)'
    )
    const text = growth.join(' ').toLowerCase()
    expect(text).not.toContain('search terms')
    expect(text).not.toContain('team member')
    expect(text).not.toContain('business day')
  })

  it('Premium', () => {
    const premium = getPlanMeta('premium').features
    expect(photoLimit('premium')).toBe(50)
    expect(premium).toContain('Up to 50 photos (Growth has 25)')
    expect(premium).toContain('Unlimited products, services, and events (Growth has 25 and 3)')
    expect(premium).toContain('3 job postings every 30 days (Growth has 1)')
    expect(productLimit('premium')).toBeNull()
    expect(eventLimit('premium')).toBeNull()
    expect(jobLimit('premium')).toBe(3)
    expect(locationLimit('premium')).toBe(3)
    expect(premium).toContain('Link up to 3 locations so each page lists the others')
    expect(premium).toContain('Upgrade up to 3 business pages (Growth has 2)')
    expect(activePostLimit('premium')).toBe(5)
    expect(premium).toContain('Up to 5 promotions running at a time (Growth has 3)')
    expect(extraButtonLimit('premium')).toBe(3)
    expect(premium).toContain('Up to 3 extra CTA buttons on your page (Growth has 2)')
  })
})

// /for-sponsors printed $299 to $999 and $49 to $99 for two add-ons nobody can
// buy. /pricing already dropped them; this keeps the two pages in step.
describe('/for-sponsors prints no price for an add-on that is not on sale', () => {
  const page = readFileSync(path.join(process.cwd(), 'app/(public)/for-sponsors/page.tsx'), 'utf8')
  const rendered = page.replace(/\{\/\*[\s\S]*?\*\/\}/g, '')

  it('shows no dollar amounts', () => {
    expect(rendered).not.toMatch(/\$\d/)
  })

  it('labels both add-ons Coming Soon', () => {
    expect(rendered.match(/Coming Soon/g)?.length).toBe(2)
  })

  it('sends the waitlist button to the form that records interest', () => {
    expect(rendered).toContain('href="/pricing#pricing-waitlist"')
    expect(rendered).not.toContain('href="/sign-up"')
  })
})

// Ticket 238: a plan belongs to the owner and covers some of their pages. The
// numbers match pageCap(), which the database enforces. Free says nothing
// about pages (founder 2026-11-21: extra pages are never stated).
describe('each paid plan says how many pages it covers', () => {
  it('Starter 1, Growth 2, Premium 3; Free has no pages line', () => {
    expect(getPlanMeta('starter').features).toContain('Upgrade 1 business page')
    expect(getPlanMeta('growth').features).toContain(
      'Upgrade up to 2 business pages, like a second location (Starter has 1)'
    )
    expect(getPlanMeta('premium').features).toContain(
      'Upgrade up to 3 business pages (Growth has 2)'
    )
    expect(getPlanMeta('free').features.join(' ')).not.toMatch(/covers|pages/i)
  })
})

// Ticket 239: the cards print "Everything in {lower}, plus:" and then only
// what the plan adds, so the lead-in has to come first on every paid plan.
describe('cards lead with what the plan below has', () => {
  it('leadIn and addedLines split each paid list', async () => {
    const { addedLines, leadIn } = await import('@/lib/stripe/plans')
    expect(leadIn(getPlanMeta('free').features)).toBeNull()
    expect(addedLines(getPlanMeta('free').features)).toEqual(getPlanMeta('free').features)
    expect(leadIn(getPlanMeta('starter').features)).toBe('Everything in Free')
    expect(leadIn(getPlanMeta('growth').features)).toBe('Everything in Starter')
    expect(leadIn(getPlanMeta('premium').features)).toBe('Everything in Growth')
    for (const slug of ['starter', 'growth', 'premium'] as const) {
      const added = addedLines(getPlanMeta(slug).features)
      expect(added).toHaveLength(getPlanMeta(slug).features.length - 1)
      expect(added.some((l) => l.startsWith('Everything in'))).toBe(false)
    }
  })
})

// Ticket 338 (founder, 2026-12-08): Free says its page is basic, Starter leads
// with the full page, and no line promises the city page (its strip is off).
describe('Plan card value lines (ticket 338)', () => {
  it('Free calls its page basic', () => {
    expect(getPlanMeta('free').features[0]).toBe(
      'A basic page with hours, contact info, and website'
    )
  })

  it('Starter leads with the full customizable page', () => {
    expect(STARTER_FULL_PAGE_LINE).toBe('The full customizable page, in the look you choose')
    expect(addedLines(getPlanMeta('starter').features)[0]).toBe(STARTER_FULL_PAGE_LINE)
    for (const opts of [
      { jobsOpen: false, marketplaceOpen: false },
      { jobsOpen: true, marketplaceOpen: true },
    ]) {
      expect(addedLines(planFeatures(getPlanMeta('starter'), opts))[0]).toBe(STARTER_FULL_PAGE_LINE)
    }
  })

  it('no plan line promises the city page', () => {
    for (const plan of PLANS) {
      for (const line of [...plan.features, plan.finePrint ?? '']) {
        expect(line).not.toMatch(/city page/i)
      }
    }
  })
})
