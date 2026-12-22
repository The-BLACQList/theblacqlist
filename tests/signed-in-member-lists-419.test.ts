// =============================================================================
// Ticket 419 (Signed-In Refresh): Recently Viewed, My Claims and Recommended
// for You on the List template.
//   * each page draws its view only behind signedInRefresh, today's markup otherwise
//   * Filled / Thin / Empty for each view (rule 39)
//   * Claims: status chips with counts, zero hidden; Title Case pills; the
//     Withdraw button only on waiting claims, named for its page (A5)
//   * rows are type-led with no logo (DR-002); a logo on file shows (448)
// =============================================================================

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/actions/claims/withdrawClaim', () => ({ withdrawClaimAction: vi.fn() }))

import { ActivityView, placeLine, type MemberPlace } from '@/components/signed-in/member/ActivityView'
import { ClaimsView, claimsShow, type MemberClaim } from '@/components/signed-in/member/ClaimsView'
import { RecommendedView } from '@/components/signed-in/member/RecommendedView'
import { entityLogo } from '@/lib/listings/logo'

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el)
const text = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
const count = (h: string, re: RegExp) => (h.match(re) ?? []).length

const place = (o: Partial<MemberPlace> = {}): MemberPlace => ({
  id: 'p1',
  name: 'Rock Steady Atlanta',
  href: '/atlanta/rock-steady',
  tagline: 'Soul food on the Westside',
  place: 'Atlanta, GA',
  ...o,
})
const places = [place(), place({ id: 'p2', name: 'Brown Sugar Babe', tagline: null }), place({ id: 'p3', name: 'Southern Queenz', place: null })]

const thisYear = new Date().getUTCFullYear()
const claim = (o: Partial<MemberClaim> = {}): MemberClaim => ({
  id: 'c1',
  status: 'pending',
  createdAt: `${thisYear}-12-14T12:00:00Z`,
  listingName: 'Rock Steady Atlanta',
  listingUrl: '/atlanta/rock-steady',
  city: 'Atlanta',
  ...o,
})

describe('page branches', () => {
  for (const [file, view] of [
    ['app/account/activity/page.tsx', 'ActivityView'],
    ['app/account/claims/page.tsx', 'ClaimsView'],
    ['app/account/recommended/page.tsx', 'RecommendedView'],
  ] as const) {
    it(`${file} draws ${view} only while signedInRefresh is on`, () => {
      const src = readFileSync(path.join(process.cwd(), file), 'utf8')
      expect(src).toMatch(new RegExp(`if \\(isFeatureEnabled\\('signedInRefresh'\\)\\) \\{[\\s\\S]*?return \\(?\\s*<${view}`))
      // Today's markup is still there for the flag-off path.
      expect(src).toContain('<main>')
    })
  }
})

describe('placeLine', () => {
  it('reads "City, ST", the city alone, or nothing', () => {
    expect(placeLine({ name: 'Atlanta', states: { code: 'GA' } })).toBe('Atlanta, GA')
    expect(placeLine({ name: 'Atlanta', states: null })).toBe('Atlanta')
    expect(placeLine(null)).toBeNull()
  })
})

describe('ActivityView', () => {
  it('Filled: header, one link row per place, name first, no image, no chips', () => {
    const h = html(createElement(ActivityView, { places }))
    expect(h).toContain('My Account')
    expect(h).toMatch(/<h1[^>]*>Recently Viewed<\/h1>/)
    expect(text(h)).toContain('Places you have opened on The BLACQList, newest first.')
    expect(count(h, /data-kit="list-row"/g)).toBe(3)
    expect(h).toMatch(/<a [^>]*href="\/atlanta\/rock-steady"[^>]*>\s*<span[^>]*>\s*<span[^>]*>\s*<span[^>]*>Rock Steady Atlanta/)
    expect(text(h)).toContain('Soul food on the Westside')
    expect(text(h)).toContain('Atlanta, GA')
    expect(h).not.toContain('<img')
    expect(h).not.toContain('data-kit="filter-tabs"')
    expect(h).not.toContain('data-testid="thin-note"')
  })

  it('Thin: one row, then "One place so far." and Find More Places', () => {
    const h = html(createElement(ActivityView, { places: [place()] }))
    expect(text(h)).toContain('One place so far. Find More Places')
  })

  it('Empty: one card, a Jost line, one sentence, two actions', () => {
    const h = html(createElement(ActivityView, { places: [] }))
    expect(count(h, /data-kit="empty-state"/g)).toBe(1)
    expect(h).toMatch(/<h2[^>]*>No Places Viewed Yet<\/h2>/)
    expect(text(h)).toContain('When you open a place on The BLACQList, it shows here so you can find your way back.')
    expect(h).toMatch(/href="\/discover"[^>]*>Find Places</)
    expect(h).toMatch(/href="\/account\/saved"[^>]*>See Places You Saved</)
    expect(h).not.toContain('data-kit="list-rows"')
  })
})

describe('logos in the rows (448)', () => {
  const row = (o: { logo_path: string | null; trust_tier: string }) => ({ name: 'Rock Steady Atlanta', ...o })
  const base = { hasBasis: true, fromInterests: true, nearYou: true }

  it('a claimed page with a logo shows it, decorative, inside the row link', () => {
    const logo = entityLogo(row({ logo_path: 'logos/rock.png', trust_tier: 'claimed' }))
    for (const h of [
      html(createElement(RecommendedView, { ...base, places: [place({ logo }), place({ id: 'p2' })] })),
      html(createElement(ActivityView, { places: [place({ logo }), place({ id: 'p2' })] })),
    ]) {
      expect(count(h, /<img/g)).toBe(1)
      expect(h).toMatch(/<a [^>]*href="\/atlanta\/rock-steady"[^>]*><span[^>]*><img [^>]*alt=""/)
      expect(h).toContain('rock.png')
    }
  })

  it('no logo, or one stored on an unclaimed page: name only, no empty box', () => {
    for (const o of [
      { logo_path: null, trust_tier: 'claimed' },
      { logo_path: 'logos/seed.png', trust_tier: 'unclaimed' },
    ]) {
      const h = html(createElement(RecommendedView, { ...base, places: [place({ logo: entityLogo(row(o)) })] }))
      expect(h).not.toContain('<img')
      expect(h).not.toContain('size-14')
    }
  })

  it('both pages read logo_path and pass it through entityLogo', () => {
    for (const f of ['app/account/recommended/page.tsx', 'app/account/activity/page.tsx']) {
      const src = readFileSync(path.join(process.cwd(), f), 'utf8')
      expect(src).toMatch(/trust_tier, logo_path,/)
      expect(src).toContain('logo: entityLogo(l)')
    }
  })
})

describe('RecommendedView', () => {
  const base = { hasBasis: true, fromInterests: true, nearYou: true }

  it('Filled: says why, near you first, rows of places', () => {
    const h = html(createElement(RecommendedView, { ...base, places }))
    expect(h).toMatch(/<h1[^>]*>Recommended for You<\/h1>/)
    expect(text(h)).toContain('Places picked from your interests and saves, near you first.')
    expect(count(h, /data-kit="list-row"/g)).toBe(3)
    expect(h).not.toContain('<img')
  })

  it('saves only: says so, with no "near you"', () => {
    const h = html(createElement(RecommendedView, { ...base, fromInterests: false, nearYou: false, places }))
    expect(text(h)).toContain('Places picked from what you save.')
    expect(text(h)).not.toContain('near you')
  })

  it('Thin: "One pick so far."', () => {
    const h = html(createElement(RecommendedView, { ...base, places: [place()] }))
    expect(text(h)).toContain('One pick so far. Find More Places')
  })

  it('Empty with nothing to go on: No Picks Yet, one Primary', () => {
    const h = html(createElement(RecommendedView, { ...base, hasBasis: false, places: [] }))
    expect(count(h, /data-kit="empty-state"/g)).toBe(1)
    expect(h).toMatch(/<h2[^>]*>No Picks Yet<\/h2>/)
    expect(count(h, /<a /g)).toBe(1)
  })

  it('Empty with saves but nothing new: No New Picks Right Now, no reassurance', () => {
    const h = html(createElement(RecommendedView, { ...base, places: [] }))
    expect(h).toMatch(/<h2[^>]*>No New Picks Right Now<\/h2>/)
    expect(text(h)).not.toMatch(/check back/i)
  })
})

describe('ClaimsView', () => {
  const filled = [
    claim({ id: 'a' }),
    claim({ id: 'b', status: 'under_review', listingName: 'Brown Sugar Babe', city: null }),
    claim({ id: 'c', status: 'approved', listingName: 'Southern Queenz' }),
    claim({ id: 'd', status: 'rejected', listingName: null, listingUrl: null }),
  ]

  it('reads ?show= safely', () => {
    expect(claimsShow('waiting')).toBe('waiting')
    expect(claimsShow('approved')).toBe('approved')
    expect(claimsShow('nonsense')).toBe('all')
    expect(claimsShow(undefined)).toBe('all')
    expect(claimsShow(['waiting'])).toBe('all')
  })

  it('Filled: header with one Primary, chips with counts, zero chip hidden', () => {
    const h = html(createElement(ClaimsView, { claims: filled, show: 'all' }))
    expect(h).toMatch(/<h1[^>]*>My Claims<\/h1>/)
    expect(text(h)).toContain('Your requests to own a page on The BLACQList.')
    expect(h).toMatch(/href="\/claim"[^>]*>Claim a Page</)
    expect(text(h)).toMatch(/All 4/)
    expect(text(h)).toMatch(/In Review 2/)
    expect(text(h)).toMatch(/Approved 1/)
    expect(text(h)).toMatch(/Rejected 1/)
    // Withdrawn has none, so its chip hides in the new look.
    expect(h).toMatch(/<li class="contents look-new:hidden"><a [^>]*href="\/account\/claims\?show=withdrawn"/)
    expect(text(h)).not.toMatch(/\(\d+\)/)
  })

  it('rows: name first, Title Case pill, sent date, city as a tag', () => {
    const h = html(createElement(ClaimsView, { claims: filled, show: 'all' }))
    expect(count(h, /data-kit="list-row"/g)).toBe(4)
    expect(text(h)).toContain('Rock Steady Atlanta Pending Review')
    expect(text(h)).toContain('Brown Sugar Babe Under Review')
    expect(text(h)).toContain(`Sent Dec 14`)
    expect(h).toMatch(/data-kit="tag"[^>]*>Atlanta</)
    expect(text(h)).toContain('Page Unavailable Rejected')
    expect(h).not.toContain('<img')
  })

  it('Withdraw only on waiting claims, 44px, named for the page', () => {
    const h = html(createElement(ClaimsView, { claims: filled, show: 'all' }))
    expect(count(h, />Withdraw Claim</g)).toBe(2)
    expect(h).toContain('aria-label="Withdraw Claim, Rock Steady Atlanta"')
    expect(h).toContain('aria-label="Withdraw Claim, Brown Sugar Babe"')
    expect(h).toMatch(/<button[^>]*class="[^"]*min-h-11/)
  })

  it('a chip filters the rows and marks itself current', () => {
    const h = html(createElement(ClaimsView, { claims: filled, show: 'waiting' }))
    expect(count(h, /data-kit="list-row"/g)).toBe(2)
    expect(h).toMatch(/<a aria-current="page"[^>]*href="\/account\/claims\?show=waiting"/)
    expect(text(h)).not.toContain('Southern Queenz')
  })

  it('an empty chip (reached by URL) says so and links back to All', () => {
    const h = html(createElement(ClaimsView, { claims: filled, show: 'withdrawn' }))
    expect(h).toMatch(/<h2[^>]*>No Claims Here<\/h2>/)
    expect(h).toMatch(/href="\/account\/claims"[^>]*>See All Claims</)
  })

  it('Thin: "One claim so far." and Claim Another Page', () => {
    const h = html(createElement(ClaimsView, { claims: [claim({ status: 'approved' })], show: 'all' }))
    expect(text(h)).toContain('One claim so far. Claim Another Page')
  })

  it('Empty: one card, No Claims Yet, one sentence, one Primary, no header Primary', () => {
    const h = html(createElement(ClaimsView, { claims: [], show: 'all' }))
    expect(count(h, /data-kit="empty-state"/g)).toBe(1)
    expect(h).toMatch(/<h2[^>]*>No Claims Yet<\/h2>/)
    expect(count(h, />Claim a Page</g)).toBe(1)
    expect(h).not.toContain('data-kit="filter-tabs"')
  })
})

describe('ClaimWithdrawButton keeps today\'s look with no newLook', async () => {
  const { ClaimWithdrawButton } = await import('@/components/claim/ClaimWithdrawButton')
  it('renders today\'s classes and no aria-label', () => {
    const h = html(createElement(ClaimWithdrawButton, { claimId: 'x' }))
    expect(h).toContain(
      'class="inline-flex items-center gap-1.5 font-subhead text-xs font-semibold text-charcoal-soft hover:text-red-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"'
    )
    expect(h).not.toContain('aria-label')
  })
})
