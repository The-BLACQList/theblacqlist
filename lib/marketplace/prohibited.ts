// =============================================================================
// What sellers can't list in the Shop (round 2, founder 2026-12-15)
// =============================================================================
// Fresh produce, meat, seafood, eggs and dairy need licences and cold shipping
// that the Shop doesn't support, so the Produce, Meat & Seafood department is
// closed to sellers. Packaged food (sauces, spices, baked goods) stays open
// under the food conditions in restricted.ts.
//
// The directory keeps the department: a brand's eggs at a store near you are
// not sold online. Only seller products are closed, here, in productSaveSchema
// and in the database (20270109000000_fresh_food_closed.sql).
//
// Policy text: docs/blacqlist/legal/marketplace/prohibited-and-restricted-items.md
// =============================================================================

import { PRODUCT_DEPARTMENTS, type ProductDepartment } from '@/lib/marketplace/departments'

export const SELLER_CLOSED_DEPARTMENTS: readonly ProductDepartment[] = ['produce_meat_seafood']

/** The departments a seller can pick, in bar order. */
export const SELLER_DEPARTMENTS: readonly ProductDepartment[] = PRODUCT_DEPARTMENTS.filter(
  (d) => !SELLER_CLOSED_DEPARTMENTS.includes(d)
)

export function isClosedToSellers(department: string | null | undefined): boolean {
  return (SELLER_CLOSED_DEPARTMENTS as readonly string[]).includes(department ?? '')
}

/** Shown under the department picker and as the save error. */
export const FRESH_FOOD_NOTE = "Fresh produce, meat, seafood, eggs and dairy can't be sold in the Shop."
export const FRESH_FOOD_ERROR = `${FRESH_FOOD_NOTE} Choose another department.`
