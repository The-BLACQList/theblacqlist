// Shop sweep, L2: production can't sell, or take a seller through setup, while
// the Seller Agreement is still a draft. Previews and local dev keep working.

import { afterEach, describe, expect, it, vi } from 'vitest'

import { draftTermsBlockSelling, isShopSelling } from '@/lib/marketplace/purchasable'
import { decideSellingOpen, sellingOpen } from '@/lib/marketplace/sellerAccess'
import { SELLER_AGREEMENT_VERSION } from '@/lib/marketplace/sellerAgreementText'

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('draftTermsBlockSelling (L2)', () => {
  it('blocks production while the version is a draft', () => {
    expect(draftTermsBlockSelling('draft-2026-11-13', 'production')).toBe(true)
  })

  it('lets production sell once the version is final', () => {
    expect(draftTermsBlockSelling('2027-01-15', 'production')).toBe(false)
  })

  it('never blocks a Preview or local dev', () => {
    expect(draftTermsBlockSelling('draft-2026-11-13', 'preview')).toBe(false)
    expect(draftTermsBlockSelling('draft-2026-11-13', 'development')).toBe(false)
  })

  it('reads the agreement in force by default', () => {
    expect(draftTermsBlockSelling()).toBe(draftTermsBlockSelling(SELLER_AGREEMENT_VERSION, 'development'))
  })

  it('leaves the flags in charge outside production', () => {
    vi.stubEnv('FEATURE_CART', 'true')
    vi.stubEnv('FEATURE_MARKETPLACE_OPEN', 'true')
    expect(isShopSelling()).toBe(true)
    expect(sellingOpen()).toBe(true)
    vi.stubEnv('FEATURE_CART', 'false')
    expect(isShopSelling()).toBe(false)
    expect(sellingOpen()).toBe(false)
  })
})

describe('sellers first: FEATURE_SELLER_SETUP (founder 2026-12-15)', () => {
  const closed = { sellerSetup: false, marketplaceOpen: false, cart: false, draftTermsBlock: false }

  it('opens seller setup on its own, before the Shop', () => {
    expect(decideSellingOpen(closed)).toBe(false)
    expect(decideSellingOpen({ ...closed, sellerSetup: true })).toBe(true)
    expect(decideSellingOpen({ ...closed, marketplaceOpen: true, cart: true })).toBe(true)
    expect(decideSellingOpen({ ...closed, marketplaceOpen: true })).toBe(false)
  })

  it('still needs the final Seller Agreement in production', () => {
    expect(decideSellingOpen({ ...closed, sellerSetup: true, draftTermsBlock: true })).toBe(false)
    expect(decideSellingOpen({ sellerSetup: true, marketplaceOpen: true, cart: true, draftTermsBlock: true })).toBe(false)
  })

  it('lets sellers set up while shoppers still cannot buy', () => {
    vi.stubEnv('FEATURE_SELLER_SETUP', 'true')
    vi.stubEnv('FEATURE_CART', 'false')
    vi.stubEnv('FEATURE_MARKETPLACE_OPEN', 'false')
    expect(sellingOpen()).toBe(true)
    expect(isShopSelling()).toBe(false)
  })

  it('is closed unless set', () => {
    vi.stubEnv('FEATURE_SELLER_SETUP', '')
    vi.stubEnv('FEATURE_CART', 'false')
    expect(sellingOpen()).toBe(false)
  })
})
