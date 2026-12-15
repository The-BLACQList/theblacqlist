'use server'

// Ticket 222: Save Draft and Send for Review on the product editor, and
// Archive. lib/marketplace/productSave.ts does the work.

import { SHOP_CLOSED_MESSAGE } from '@/lib/constants/marketplace'
import { sellingOpen } from '@/lib/marketplace/sellerAccess'
import { archiveProduct, saveProduct, type ProductActionState } from '@/lib/marketplace/productSave'

export type UpdateProductState = ProductActionState

export async function updateProductAction(_prev: unknown, formData: FormData): Promise<UpdateProductState> {
  // Ticket 308: the Shop is parked until after launch. Server Action ids are
  // callable without the page, so the switch is checked here too, before any
  // table is touched.
  if (!sellingOpen()) return { error: SHOP_CLOSED_MESSAGE }
  return saveProduct(formData, 'update')
}

export async function archiveProductAction(productId: string): Promise<{ success: true } | { error: string }> {
  if (!sellingOpen()) return { error: SHOP_CLOSED_MESSAGE }
  return archiveProduct(productId)
}
