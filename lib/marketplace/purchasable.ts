import { APP_ENV, isFeatureEnabled, type AppEnv } from '@/lib/env'
import { SELLER_AGREEMENT_VERSION } from '@/lib/marketplace/sellerAgreementText'

// Ticket 221. The one place public pages get Shop products from.
//
// [Decision — founder, 2026-11-13] seller products check out on The BLACQList
// only, and a sold-out item is hidden everywhere until it is restocked.
//
// Public pages read products from the marketplace_purchasable_products view,
// never from marketplace_products. The view (migration 20261222000000) keeps a
// product only while it can be bought now: active and approved, on a
// published Growth or Premium page, a seller with charges and payouts on and
// not suspended, shipping set for a physical item, and at least one variant in
// stock. Its min_price_cents is the lowest in-stock price.
//
// SQL can't see env, so the flags live here. Until FEATURE_CART and
// FEATURE_MARKETPLACE_OPEN are both on, public pages show no products at all.
// Services are not affected: they stay link-out.

export const PURCHASABLE_PRODUCTS_VIEW = 'marketplace_purchasable_products' as const

/**
 * Shop sweep, L2. The Seller Agreement is still a draft that counsel has not
 * signed off (docs/blacqlist/legal/marketplace/README.md, go-live rule). While
 * its version starts with `draft-`, production can't sell and can't take a
 * seller through setup, whatever the flags say. Previews keep working, so the
 * Shop stays testable on staging.
 */
export function draftTermsBlockSelling(version: string = SELLER_AGREEMENT_VERSION, env: AppEnv = APP_ENV): boolean {
  return env === 'production' && version.startsWith('draft-')
}

/** True when public pages may show Shop products. */
export function isShopSelling(): boolean {
  return isFeatureEnabled('cart') && isFeatureEnabled('marketplaceOpen') && !draftTermsBlockSelling()
}

/**
 * Generated types make every view column nullable, because Postgres can't
 * prove a view column NOT NULL. These come from NOT NULL columns of
 * marketplace_products, or, for min_price_cents, from rows the view keeps (an
 * in-stock variant always has a price), so they never are. Pass the keys a
 * read selected to .overrideTypes(), which merges them onto the row type.
 */
export interface PurchasableNonNull {
  id: string
  listing_id: string
  name: string
  global_slug: string
  shipping_options: string
  min_price_cents: number
}
