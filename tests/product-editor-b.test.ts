// =============================================================================
// Redesign B (2026-12-15): the one-page editor's small rules
// =============================================================================
// The shop's return policy as product return days, the price check the
// checklist reads, and where a save error or a Still Needed line sends the
// seller.
// =============================================================================

import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn(), createServiceClient: vi.fn() }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/analytics/server', () => ({ trackServerEvent: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }) }))

import { returnDaysFor } from '@/lib/marketplace/productWorkspace'
import { priceLooksValid } from '@/components/marketplace/editor/VariantsEditor'
import { ProductEditor, problemTarget, sectionOf } from '@/components/marketplace/editor/ProductEditor'

describe('returnDaysFor', () => {
  it('maps the sell page policy to return days', () => {
    expect(returnDaysFor('none')).toBe(0)
    expect(returnDaysFor('14_days')).toBe(14)
    expect(returnDaysFor('30_days')).toBe(30)
  })
  it('gives null when the shop set none', () => {
    expect(returnDaysFor(null)).toBeNull()
    expect(returnDaysFor(undefined)).toBeNull()
    expect(returnDaysFor('60_days')).toBeNull()
  })
})

describe('priceLooksValid', () => {
  it('takes dollars with up to 2 decimals above 0', () => {
    expect(priceLooksValid('12')).toBe(true)
    expect(priceLooksValid('12.5')).toBe(true)
    expect(priceLooksValid('12.50')).toBe(true)
    expect(priceLooksValid('$12')).toBe(true)
  })
  it('refuses blank, zero and odd input', () => {
    for (const v of ['', '0', '0.00', '-1', '12.345', 'abc']) expect(priceLooksValid(v)).toBe(false)
  })
})

describe('sectionOf and problemTarget', () => {
  it('sends a field error to its section', () => {
    expect(sectionOf('name')).toBe('basics')
    expect(sectionOf('product_type')).toBe('basics')
    expect(sectionOf('variants.0.price')).toBe('price')
    expect(sectionOf('new_profile_name')).toBe('shipping')
    expect(sectionOf('compare_at_price')).toBe('more')
    expect(sectionOf('form')).toBeNull()
  })
  it('sends a Still Needed line to the field that fixes it', () => {
    expect(problemTarget('Choose a shipping profile.').field).toBe('shipping_profile_id')
    expect(problemTarget('Confirm you meet the conditions for this category.').field).toBe('restricted_attest')
    expect(problemTarget('Add a real Main photo.').section).toBe('photos')
    expect(problemTarget('Add the file buyers will download.').section).toBe('photos')
  })
})

describe('the new product page before the draft', () => {
  const html = renderToStaticMarkup(
    createElement(ProductEditor, {
      action: async () => null,
      listings: [{ id: '00000000-0000-4000-8000-000000000001', name: 'Shop' }],
      options: [],
      variants: [],
      shippingProfiles: [],
      autosave: true,
    })
  )
  it('shows the rail with what is left and waits on the photos', () => {
    expect(html).toContain('Before You Send for Review')
    expect(html).toContain('data-photos-waiting')
    expect(html).toContain('New Product · Not Saved Yet')
  })
  it('keeps Send for Review off until the draft exists', () => {
    expect(html).toMatch(/<button type="submit" value="review" disabled=""/)
  })
})
