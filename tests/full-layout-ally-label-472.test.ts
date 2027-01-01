// =============================================================================
// The full page layout names Ally only (ticket 472)
//
// Founder decision 2026-10-16 and Terms §4: a Black-owned page carries no
// ownership label; an Ally page does. The full layout is a paid one, so a
// Black-Owned badge there would be a label that depends on the plan.
// =============================================================================

import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { buildChapterData } from '@/components/entity-page/chapters/model'
import { liveStorefrontPreset } from '@/components/entity-page/chapters/live'
import { Facts } from '@/components/entity-page/chapters/parts'
import { ALLY_ONE_LINER, BLACK_INSTITUTION_ONE_LINER } from '@/lib/constants/listing'
import { storefrontEntity } from '@/lib/example/fixtures/storefront'
import type { EntityPageData } from '@/types'

const NOW = new Date('2026-12-23T17:00:00Z')

function data(over: Partial<EntityPageData>) {
  const e: EntityPageData = { ...storefrontEntity(NOW), ...over }
  return buildChapterData(e, liveStorefrontPreset(e), NOW, {
    initialSaved: false,
    userId: null,
    isOwner: false,
    hasReviewed: false,
    path: '/atlanta/business/sample-co',
  })
}

describe('the full layout’s ownership label', () => {
  it('says nothing on a Black-owned page', () => {
    const d = data({ ownership_label: 'black_owned' })
    expect(d.badges.map((b) => b.label)).not.toContain('Black-Owned')
    expect(d.badges.filter((b) => b.tier === null)).toEqual([])
    expect(d.labelNote).toBeNull()
    const html = renderToStaticMarkup(createElement(Facts, { data: d }))
    expect(html).not.toContain('Black-Owned')
    expect(html).not.toContain('Ally')
  })

  it('names an Ally page and says what that means', () => {
    const d = data({ ownership_label: 'ally' })
    expect(d.badges[0]).toEqual({ label: 'Ally', tier: null })
    const html = renderToStaticMarkup(createElement(Facts, { data: d }))
    expect(html).toContain('<span class="badge">Ally</span>')
    expect(html).toContain(ALLY_ONE_LINER)
    expect(html).toContain('href="/about#who-we-feature"')
  })

  it('names a Black Institution and never calls it Black-Owned (ticket 508)', () => {
    const d = data({ ownership_label: 'black_institution' })
    expect(d.badges[0]).toEqual({ label: 'Black Institution', tier: null })
    const html = renderToStaticMarkup(createElement(Facts, { data: d }))
    expect(html).toContain('<span class="badge">Black Institution</span>')
    expect(html).toContain(BLACK_INSTITUTION_ONE_LINER)
    expect(html).not.toContain('Black-Owned')
    expect(html).not.toContain('Ally')
  })

  it('calls a creator an Ally Creator', () => {
    const d = data({ ownership_label: 'ally', entity_type: 'creator' })
    expect(d.badges[0]).toEqual({ label: 'Ally Creator', tier: null })
    expect(d.labelNote?.label).toBe('Ally Creator')
  })

  it('keeps the trust badge beside it', () => {
    const labels = (o: 'ally' | 'black_owned') =>
      data({ ownership_label: o, trust_tier: 'verified' }).badges.map((b) => b.label)
    expect(labels('ally')).toEqual(['Ally', 'Verified'])
    expect(labels('black_owned')).toEqual(['Verified'])
  })
})
