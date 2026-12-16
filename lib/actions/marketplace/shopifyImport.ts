'use server'

// Ticket 360 (Shop round 2, 2f): Bring Your Shopify Products.
// lib/marketplace/import/shopifyImport.ts does the work.

import { SHOP_CLOSED_MESSAGE } from '@/lib/constants/marketplace'
import { sellingOpen } from '@/lib/marketplace/sellerAccess'
import { createClient } from '@/lib/supabase/server'
import {
  existingImports,
  importShopifyProduct,
  readShopifyStore,
  type ExistingState,
  type ImportOneResult,
  type StoreRead,
} from '@/lib/marketplace/import/shopifyImport'
import { IMPORT_MAX_PRODUCTS } from '@/lib/marketplace/import/shopify'

const isId = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v)
const SIGNED_OUT = 'You must be signed in.'

async function userId(): Promise<string | null> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return user?.id ?? null
}

export async function readShopifyStoreAction(listingId: string, link: string, page: number): Promise<StoreRead> {
  // Server Action ids are callable without the page, so the switch is checked here too.
  if (!sellingOpen()) return { ok: false, error: SHOP_CLOSED_MESSAGE }
  if (!isId(listingId) || typeof link !== 'string' || typeof page !== 'number') return { ok: false, error: 'Paste your store address.' }
  const id = await userId()
  if (!id) return { ok: false, error: SIGNED_OUT }
  return readShopifyStore(id, listingId, link, page)
}

export async function existingImportsAction(
  listingId: string,
  handles: string[]
): Promise<Record<string, ExistingState> | { error: string }> {
  if (!sellingOpen()) return { error: SHOP_CLOSED_MESSAGE }
  if (!isId(listingId) || !Array.isArray(handles)) return { error: 'Something went wrong. Reload and try again.' }
  const clean = handles.filter((h): h is string => typeof h === 'string' && h.length > 0 && h.length <= 255).slice(0, IMPORT_MAX_PRODUCTS * 20)
  const id = await userId()
  if (!id) return { error: SIGNED_OUT }
  return (await existingImports(id, listingId, clean)) ?? { error: 'Something went wrong. Reload and try again.' }
}

export async function importShopifyProductAction(listingId: string, product: unknown): Promise<ImportOneResult> {
  if (!sellingOpen()) return { status: 'failed', name: 'This product', message: SHOP_CLOSED_MESSAGE, stop: true }
  if (!isId(listingId)) return { status: 'failed', name: 'This product', message: 'Something went wrong. Reload and try again.', stop: true }
  const id = await userId()
  if (!id) return { status: 'failed', name: 'This product', message: SIGNED_OUT, stop: true }
  return importShopifyProduct(id, listingId, product)
}
