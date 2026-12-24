// Ticket 485: the policies say what the claim and new-page source record keeps,
// in the founder's approved words (2026-12-23).

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

import { CookiePolicy } from '@/app/(public)/cookies/CookiePolicy'
import { PrivacyPolicy } from '@/app/(public)/privacy/PrivacyPolicy'
import { COOKIE_POLICY_UPDATE, DISCOVER_CITY_UPDATE, latestLabel } from '@/lib/legal/policyUpdate'

const text = (html: string) => html.replace(/<[^>]+>/g, '').replace(/&#x27;/g, "'").replace(/\s+/g, ' ')

describe('the policies on where someone came from', () => {
  it('names claims, pages and all four tags in the Privacy Policy, before and after the import update', () => {
    for (const importUpdate of [false, true]) {
      const page = text(renderToStaticMarkup(createElement(PrivacyPolicy, { version: 'next', importUpdate })))
      expect(page).toContain(
        'When you create an account, claim a page or add a business, where you came from: the campaign tags in the link you followed to our site (utm_source, utm_medium, utm_campaign and utm_content) and the name of the website that sent you, such as instagram.com, but not the full address of that page. We keep this with your account, claim or page to learn which outreach brings people in, and we never use it for advertising'
      )
    }
  })

  it('says the same in the Cookie Policy', () => {
    const page = text(renderToStaticMarkup(createElement(CookiePolicy, { version: 'next' })))
    expect(page).toContain(
      'If you create an account, claim a page or add a business, we save it with that, so we can learn which outreach brings people in. It is never shared with anyone or used for advertising.'
    )
    expect(page).toContain(
      'the campaign tags in the link you followed (utm_source, utm_medium, utm_campaign and utm_content) and the name of the website that sent you, such as instagram.com, but not the full address of that page.'
    )
  })

  it('shows the newer of the Cookie Policy dates when the Discover city is on', () => {
    const page = renderToStaticMarkup(createElement(CookiePolicy, { version: 'next', discoverCity: true }))
    const newest = latestLabel(COOKIE_POLICY_UPDATE.postedOnLabel, DISCOVER_CITY_UPDATE.postedOnLabel)
    expect(page).toContain(`Last updated: ${newest}`)
  })
})
