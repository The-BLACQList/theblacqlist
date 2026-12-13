// Shop sweep, L2: production can't sell, or take a seller through setup, while
// the Seller Agreement is still a draft. Previews and local dev keep working.

import { afterEach, describe, expect, it, vi } from 'vitest'

import { draftTermsBlockSelling, isShopSelling } from '@/lib/marketplace/purchasable'
import { sellingOpen } from '@/lib/marketplace/sellerAccess'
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
