// =============================================================================
// Ticket 359: the owner's share prompt and post
// =============================================================================
// Founder 2026-12-11: when an owner finishes their page, invite them to share
// "Check out my business on The BLACQList". Pinned here:
//   * the owner card says "Check out my business on"; anything else is the
//     visitor card;
//   * the owner caption never says "verified" or "Black-owned";
//   * the Home card shows only for a complete, live page not yet shared or
//     closed;
//   * the emails offer Share Your Page only to the page's owner, and the stale
//     "private preview" and "premium features" lines are gone.
// =============================================================================

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { render } from '@react-email/components'

import { ClaimApprovedEmail } from '@/lib/email/templates/claim-approved'
import { EntityApprovedEmail } from '@/lib/email/templates/entity-approved'
import {
  SHARE_CARD_COOKIE_PREFIX,
  ownerCardUrl,
  shareCardCookieName,
  showShareCard,
} from '@/lib/dashboard/shareCard'
import { ownerCaption, profileCaption } from '@/lib/share/captions'
import { withUtm } from '@/lib/share/links'
import { CARD_HEADLINE, ListingCard, parseCardVoice } from '@/lib/share/listingCard'

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const ID = '3f2b6c1e-8d4a-4b7e-9c2f-1a2b3c4d5e6f'

describe('owner caption', () => {
  it("is in the owner's voice and names the business", () => {
    expect(
      ownerCaption({
        businessName: " Mama's Kitchen ",
        categoryName: 'Restaurant',
        cityName: 'Atlanta',
      })
    ).toBe(
      "Check out my business on The BLACQList 🖤 Mama's Kitchen, Restaurant in Atlanta. Come see us."
    )
  })

  it('reads cleanly without a category or city', () => {
    expect(ownerCaption({ businessName: 'Kinfolk' })).toBe(
      'Check out my business on The BLACQList 🖤 Kinfolk. Come see us.'
    )
  })

  it('never says verified or Black-owned', () => {
    const text = ownerCaption({
      businessName: 'Kinfolk',
      categoryName: 'Café',
      cityName: 'Atlanta',
    })
    expect(text).not.toMatch(/verified/i)
    expect(text).not.toMatch(/black-owned/i)
  })

  it('leaves the visitor caption alone', () => {
    expect(profileCaption({ businessName: 'Kinfolk' })).toMatch(/^Look what I found/)
  })
})

describe('owner card', () => {
  const data = {
    name: 'Kinfolk Coffee',
    categoryName: 'Café',
    cityLabel: 'Atlanta, GA',
    coverDataUrl: null,
    markDataUrl: 'data:image/png;base64,AA==',
  }

  it('only "owner" picks the owner voice', () => {
    expect(parseCardVoice('owner')).toBe('owner')
    expect(parseCardVoice(null)).toBe('visitor')
    expect(parseCardVoice('OWNER')).toBe('visitor')
    expect(parseCardVoice('admin')).toBe('visitor')
  })

  it.each(['og', 'story', 'feed'] as const)('swaps only the headline (%s)', (format) => {
    const owner = renderToStaticMarkup(createElement(ListingCard, { data, format, voice: 'owner' }))
    const visitor = renderToStaticMarkup(createElement(ListingCard, { data, format }))
    expect(owner).toContain(CARD_HEADLINE.owner)
    expect(owner).not.toContain(CARD_HEADLINE.visitor)
    expect(visitor).toContain(CARD_HEADLINE.visitor)
    expect(owner.replace(CARD_HEADLINE.owner, '')).toBe(visitor.replace(CARD_HEADLINE.visitor, ''))
  })

  it('the route reads voice and keeps the published-only 404', () => {
    const route = read('app/api/share-card/listing/[slug]/route.tsx')
    expect(route).toContain("parseCardVoice(search.get('voice'))")
    expect(route).toContain("if (!entity) return new Response('Not found', { status: 404 })")
  })

  it('the page OG image stays the visitor card', () => {
    const page = read('app/[citySlug]/[entityType]/[listingSlug]/page.tsx')
    expect(page).not.toContain('voice=owner')
  })

  it('owner links carry their own campaign', () => {
    expect(ownerCardUrl('kinfolk', 'story')).toBe(
      '/api/share-card/listing/kinfolk?format=story&voice=owner'
    )
    const u = new URL(
      withUtm('https://theblacqlist.com/atlanta/business/kinfolk', 'instagram_story', 'owner_share')
    )
    expect(u.searchParams.get('utm_campaign')).toBe('owner_share')
    expect(u.searchParams.get('utm_medium')).toBe('social')
  })
})

describe('Your Page Is Ready card', () => {
  const ready = { checklistDone: true, status: 'published', shared: false, closed: false }

  it('shows for a complete, live page', () => {
    expect(showShareCard(ready)).toBe(true)
  })

  it.each([
    ['an unfinished page', { checklistDone: false }],
    ['a page in review', { status: 'pending' }],
    ['a draft', { status: 'draft' }],
    ['a page already shared', { shared: true }],
    ['a closed card', { closed: true }],
  ])('hides for %s', (_label, change) => {
    expect(showShareCard({ ...ready, ...change })).toBe(false)
  })

  it('keeps one Not Now cookie per page, and only for a real id', () => {
    expect(shareCardCookieName(ID)).toBe(`${SHARE_CARD_COOKIE_PREFIX}${ID}`)
    expect(shareCardCookieName('not-an-id')).toBeNull()
    expect(shareCardCookieName('')).toBeNull()
  })

  it('Business Home wires the card, Quick Actions and the email link', () => {
    const page = read('app/dashboard/page.tsx')
    expect(page).toContain('<SharePageCard')
    expect(page).toContain('hasOwnerShared(supabase, listing.id)')
    expect(page).toMatch(/autoOpen: sharePage\?\.id === listing\.id/)
    // Share Your Page only for a live page: the share image 404s before that.
    expect(page).toMatch(/const shareProps = live\s*\?/)
  })
})

describe('owner emails', () => {
  const URL_ = 'https://theblacqlist.com/atlanta/business/kinfolk'

  it('Is Live offers Share Your Page to the owner, linking to the dashboard sheet', async () => {
    const html = await render(
      EntityApprovedEmail({
        listingName: 'Kinfolk',
        listingUrl: URL_,
        ownerManages: true,
        shareListingId: ID,
      })
    )
    expect(html).toContain('Share Your Page')
    expect(html).toContain(`https://theblacqlist.com/dashboard?share=${ID}`)
    expect(html).toContain('Check out my')
  })

  it('Is Live has no Share Your Page for a community submission', async () => {
    const html = await render(EntityApprovedEmail({ listingName: 'Kinfolk', listingUrl: URL_ }))
    expect(html).not.toContain('Share Your Page')
    expect(html).not.toContain('?share=')
  })

  it('approveEntity passes the id only on the owner path', () => {
    expect(read('lib/actions/admin/approveEntity.ts')).toContain(
      'shareListingId: ownerPath ? listingId : null'
    )
  })

  it('Claim Approved offers Share Your Page for a live page only', async () => {
    const live = await render(ClaimApprovedEmail({ listingName: 'Kinfolk', shareListingId: ID }))
    const notLive = await render(ClaimApprovedEmail({ listingName: 'Kinfolk' }))
    expect(live).toContain(`/dashboard?share=${ID}`)
    expect(notLive).not.toContain('Share Your Page')
    expect(read('lib/actions/admin/approveClaim.ts')).toContain(
      "shareListingId: listing.status === 'published' ? listing.id : null"
    )
  })

  it('Claim Approved no longer promises premium features for verifying', async () => {
    const html = await render(ClaimApprovedEmail({ listingName: 'Kinfolk' }))
    expect(html).not.toMatch(/premium features/i)
    expect(html).not.toMatch(/badge/i)
    expect(html).toContain('Verified')
  })
})
