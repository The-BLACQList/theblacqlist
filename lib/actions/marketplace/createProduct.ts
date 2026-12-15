'use server'

// Ticket 222: the product editor. A new product is always saved as a draft, so
// the seller can add its photos or file on the edit page before sending it for
// review. lib/marketplace/productSave.ts does the work for both actions.

import { SHOP_CLOSED_MESSAGE } from '@/lib/constants/marketplace'
import { sellingOpen } from '@/lib/marketplace/sellerAccess'
import { saveProduct, type ProductActionState } from '@/lib/marketplace/productSave'

export type CreateProductState = ProductActionState

export async function createProductAction(_prev: unknown, formData: FormData): Promise<CreateProductState> {
  // Ticket 308: the Shop is parked until after launch. Server Action ids are
  // callable without the page, so the switch is checked here too, before any
  // table is touched.
  if (!sellingOpen()) return { error: SHOP_CLOSED_MESSAGE }
  return saveProduct(formData, 'create')
}
