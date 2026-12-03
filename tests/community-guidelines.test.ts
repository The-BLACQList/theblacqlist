import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

// Ticket 299. Founder rules of 2026-12-01, published on /guidelines and pointed
// to from Terms sections 6, 8 and 12:
//   - racist or discriminatory language or behavior: banned
//   - behavior against uplifting Black-owned businesses: restricted
//   - AI images are fine for flyers and ads, never for product photos
//   - a person decides; one appeal by replying within 14 days
// This pins the rules so a later edit can't quietly soften or drop one.

const REPO_ROOT = path.resolve(__dirname, '..')

function copyOf(rel: string): string {
  return readFileSync(path.join(REPO_ROOT, rel), 'utf8')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/&apos;/g, "'")
    .replace(/\{' '\}/g, ' ')
    .replace(/\s+/g, ' ')
}

const page = copyOf('app/(public)/guidelines/page.tsx')
const terms = copyOf('app/(public)/terms/TermsOfService.tsx')

describe('Community Guidelines page (ticket 299)', () => {
  it('bans for racist or discriminatory language or behavior', () => {
    expect(page).toContain('Racist or discriminatory language or behavior is not allowed')
    expect(page).toContain('your account is banned')
  })

  it('restricts for working against the goal, and says what restricted means', () => {
    expect(page).toContain('uplift Black-owned businesses')
    expect(page).toContain('your account is restricted')
    expect(page).toContain("they don't appear in Discover or search")
  })

  it('says the rules are about conduct and apply to every account', () => {
    expect(page).toContain('These rules are about what people do, never who they are.')
  })

  it('allows AI for flyers and ads but not for product photos', () => {
    expect(page).toContain('Photos of your products, food, work or space must be real.')
    expect(page).toContain('Flyers and ads can use AI.')
  })

  it('points owners to photographers and graphic designers', () => {
    // The parent category, where photographers are filed (ticket 312).
    expect(page).toContain("slug: 'photography-videography'")
    expect(page).toContain("slug: 'graphic-design'")
  })

  it('has a person decide and offers one appeal within 14 days', () => {
    expect(page).toContain('A person on our team looks at every report and makes the call.')
    expect(page).toContain('You can appeal once.')
    expect(page).toContain('within 14 days')
  })

  it('never calls photos verified and uses no em dashes', () => {
    expect(page).not.toMatch(/verified/i)
    expect(page).not.toContain('—')
  })
})

describe('Terms point to the guidelines (ticket 299)', () => {
  it('links sections 6 and 12 to /guidelines', () => {
    expect(terms.match(/href="\/guidelines"/g)?.length).toBe(2)
    expect(terms).not.toContain('our community standards')
  })

  it('lists hate, AI product photos and anti-mission conduct as prohibited uses', () => {
    expect(terms).toContain('Post hateful, racist, or discriminatory content')
    expect(terms).toContain('Present AI-generated or AI-altered images as real photos')
    expect(terms).toContain("Work against the Platform's purpose of supporting Black-owned businesses")
  })

  it('names restrict, ban, a person deciding and one appeal in section 12', () => {
    expect(terms).toContain('Racist or discriminatory language or behavior leads to a ban.')
    expect(terms).toContain('A person on our team makes every restrict or ban decision.')
    expect(terms).toContain('you may appeal once by replying to that email within 14 days')
  })
})
