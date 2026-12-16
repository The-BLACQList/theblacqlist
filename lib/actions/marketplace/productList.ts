'use server'

// Shop round 2, 2b: Duplicate, Quick Edit and bulk actions on the products
// list. lib/marketplace/productListActions.ts does the work.

import { SHOP_CLOSED_MESSAGE } from '@/lib/constants/marketplace'
import { sellingOpen } from '@/lib/marketplace/sellerAccess'
import {
  bulkProducts,
  duplicateProduct,
  quickEditProduct,
  type BulkOp,
  type ListActionResult,
} from '@/lib/marketplace/productListActions'
import type { QuickEditInput } from '@/lib/marketplace/productsList'

const isId = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v)

export async function duplicateProductAction(productId: string): Promise<ListActionResult> {
  // Server Action ids are callable without the page, so the switch is checked here too.
  if (!sellingOpen()) return { error: SHOP_CLOSED_MESSAGE }
  if (!isId(productId)) return { error: 'Product not found.' }
  return duplicateProduct(productId)
}

export async function quickEditProductAction(productId: string, input: QuickEditInput): Promise<ListActionResult> {
  if (!sellingOpen()) return { error: SHOP_CLOSED_MESSAGE }
  if (!isId(productId) || typeof input?.price !== 'string') return { error: 'Product not found.' }
  const quantity = typeof input.quantity === 'string' ? input.quantity : null
  return quickEditProduct(productId, { price: input.price, quantity })
}

export async function bulkProductsAction(ids: string[], action: BulkOp): Promise<ListActionResult> {
  if (!sellingOpen()) return { error: SHOP_CLOSED_MESSAGE }
  if (!Array.isArray(ids) || !ids.every(isId)) return { error: 'Product not found.' }
  if (!action || !['archive', 'restore', 'stock'].includes(action.op)) return { error: 'Something went wrong.' }
  const op: BulkOp =
    action.op === 'stock' ? { op: 'stock', quantity: String((action as { quantity?: unknown }).quantity ?? '') } : { op: action.op }
  return bulkProducts(ids, op)
}
