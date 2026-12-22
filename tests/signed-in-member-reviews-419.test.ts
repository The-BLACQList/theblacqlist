// =============================================================================
// Ticket 419 (Signed-In Refresh): My Reviews on the List template.
//   * the page draws ReviewsView only behind signedInRefresh, today's markup otherwise
//   * Filled: chips All / Owner Replied / Being Checked with counts, zero hidden
//   * rows: place name first, "N of 5", a 2-line body, "Dec 14 · Owner Replied"
//   * Thin: "One review so far." + Review Another Place
//   * Empty: one card, No Reviews Yet, the board sentence, two actions
//   * shared helpers: Stars, shortDate, button classes
// =============================================================================

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { BTN_PRIMARY, BTN_SECONDARY, TEXT_LINK, shortDate } from '@/components/signed-in/member/look'
import { ReviewsView, reviewsShow, type MemberReview } from '@/components/signed-in/member/ReviewsView'
import { Stars } from '@/components/signed-in/member/Stars'

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el)
const text = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()

const thisYear = new Date().getUTCFullYear()
const review = (o: Partial<MemberReview> = {}): MemberReview => ({
  id: 'r1',
  rating: 5,
  title: 'Worth the wait',
  body: 'The shrimp and grits were worth the wait.',
  status: 'published',
  rejectionReason: null,
  createdAt: `${thisYear}-12-14T12:00:00Z`,
  ownerReplied: false,
  listingName: 'Rock Steady Atlanta',
  listingUrl: '/atlanta/rock-steady',
  ...o,
})

const filled = [
  review({ id: 'a', ownerReplied: true }),
  review({ id: 'b', listingName: 'Brown Sugar Babe', rating: 4, createdAt: `${thisYear}-12-09T12:00:00Z` }),
  review({ id: 'c', listingName: 'Southern Queenz', status: 'pending_approval' }),
  review({ id: 'd', listingName: 'Gone Place', status: 'rejected', rejectionReason: 'Not about a visit', listingUrl: null }),
]

describe('page branch', () => {
  const src = readFileSync(path.join(process.cwd(), 'app/account/reviews/page.tsx'), 'utf8')
  it('draws ReviewsView only while signedInRefresh is on', () => {
    expect(src).toMatch(/if \(isFeatureEnabled\('signedInRefresh'\)\) \{[\s\S]*?return <ReviewsView/)
  })
  it("keeps today's markup for the flag-off path", () => {
    expect(src).toContain('Discover Businesses')
    expect(src).toContain('aria-label="My reviews"')
  })
  it('reads the owner reply to drive Owner Replied', () => {
    expect(src).toContain('owner_response')
  })
})

describe('ReviewsView: Filled', () => {
  const h = html(createElement(ReviewsView, { reviews: filled, show: 'all' }))
  const t = text(h)

  it('has the board header: eyebrow, h1, sentence and one Primary', () => {
    expect(h).toContain('My Account')
    expect(h).toMatch(/<h1[^>]*>My Reviews<\/h1>/)
    expect(t).toContain('The reviews you have written about places on The BLACQList.')
    expect(h.split(BTN_PRIMARY).length - 1).toBe(1)
    expect(t).toContain('Find a Place to Review')
  })

  it('has chips with counts and the current one marked', () => {
    expect(h).toMatch(/aria-current="page"[^>]*>All<span[^>]*>4<\/span>/)
    expect(h).toMatch(/>Owner Replied<span[^>]*>1<\/span>/)
    expect(h).toMatch(/>Being Checked<span[^>]*>1<\/span>/)
  })

  it('draws each row place-first with "N of 5" and the meta line', () => {
    expect(t).toContain('Rock Steady Atlanta')
    expect(t).toContain('Rated 5 of 5')
    expect(t).toContain('Rated 4 of 5')
    expect(t).toContain('Dec 14 · Owner Replied')
    expect(t).toContain('Dec 9')
    expect(h).toContain('line-clamp-2')
  })

  it('shows status only as a pill, in Title Case', () => {
    expect(h).toMatch(/data-kind="waiting"[^>]*>[\s\S]*?Being Checked/)
    expect(h).toMatch(/data-kind="no"[^>]*>[\s\S]*?Not Published/)
    expect(t).toContain('Why: Not about a visit')
    expect(t).not.toContain('Published Published')
  })

  it('links a row to its place, and leaves a row with no place unlinked', () => {
    expect(h).toContain('href="/atlanta/rock-steady"')
    expect(h).not.toMatch(/<a[^>]*>[^<]*<span[^>]*>[^<]*Gone Place/)
  })

  it('has no Thin line, no parentheses and no zero counts', () => {
    expect(h).not.toContain('thin-note')
    expect(t).not.toMatch(/\(\d+\)/)
  })
})

describe('ReviewsView: filters', () => {
  it('Owner Replied shows only replied rows', () => {
    const t = text(html(createElement(ReviewsView, { reviews: filled, show: 'replied' })))
    expect(t).toContain('Rock Steady Atlanta')
    expect(t).not.toContain('Brown Sugar Babe')
  })
  it('hides a zero chip and gives a compact empty for a chip with nothing in it', () => {
    const one = [review({ ownerReplied: false })]
    const h = html(createElement(ReviewsView, { reviews: [...one, review({ id: 'z' })], show: 'replied' }))
    expect(h).toMatch(/<li class="contents look-new:hidden"><a[^>]*>Being Checked/)
    expect(text(h)).toContain('No Owner Replies Yet')
    expect(text(h)).toContain('See All Reviews')
  })
  it('reads ?show= safely', () => {
    expect(reviewsShow('replied')).toBe('replied')
    expect(reviewsShow('checking')).toBe('checking')
    expect(reviewsShow(['replied'])).toBe('all')
    expect(reviewsShow('<x>')).toBe('all')
    expect(reviewsShow(undefined)).toBe('all')
  })
})

describe('ReviewsView: Thin', () => {
  const h = html(createElement(ReviewsView, { reviews: [review()], show: 'all' }))
  it('adds the one plain line and a link to review another place', () => {
    expect(text(h)).toContain('One review so far. Review Another Place')
    expect(h).toContain('data-testid="thin-note"')
  })
})

describe('ReviewsView: Empty', () => {
  const h = html(createElement(ReviewsView, { reviews: [], show: 'all' }))
  const t = text(h)
  it('is one card with one Jost line, one sentence and two actions', () => {
    expect(h.match(/data-kit="empty-state"/g)).toHaveLength(1)
    expect(t).toContain('No Reviews Yet')
    expect(t).toContain(
      'When you review a place, it shows here with any reply from the owner. Reviews help other members choose where to go.'
    )
    expect(t).toContain('Find a Place to Review')
    expect(t).toContain('See Places You Saved')
    expect(h).toContain('href="/account/saved"')
  })
  it('puts the Primary in the card, not the header, and shows no chips', () => {
    expect(h.split(BTN_PRIMARY).length - 1).toBe(1)
    expect(h).not.toContain('data-kit="filter-tabs"')
  })
})

describe('shared member helpers', () => {
  it('Stars says the rating in words and hides the icons', () => {
    const h = html(createElement(Stars, { rating: 3 }))
    expect(text(h)).toBe('Rated 3 of 5')
    expect(h).toContain('aria-hidden="true"')
    expect(h.match(/fill-ink/g)).toHaveLength(3)
    expect(text(html(createElement(Stars, { rating: 9 })))).toBe('Rated 5 of 5')
  })
  it('shortDate drops the year only for this year', () => {
    const now = new Date('2026-12-20T00:00:00Z')
    expect(shortDate('2026-12-14T12:00:00Z', now)).toBe('Dec 14')
    expect(shortDate('2025-03-02T12:00:00Z', now)).toBe('Mar 2, 2025')
  })
  it('buttons and links are 44px targets in 16px type', () => {
    for (const c of [BTN_PRIMARY, BTN_SECONDARY, TEXT_LINK]) {
      expect(c).toContain('min-h-11')
      expect(c).toContain('text-base')
      expect(c).not.toMatch(/text-\[1[0-5]px\]|brand-black|gold/)
    }
  })
})
