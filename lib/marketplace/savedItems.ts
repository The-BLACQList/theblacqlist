import 'server-only'

import { untyped } from '@/lib/actions/saved-lists/shared'
import { resolveMediaPath } from '@/lib/listings/coverImage'
import { createServiceClient } from '@/lib/supabase/server'
import type { createClient } from '@/lib/supabase/server'

import { inSaveOrder, keysFromRows, SAVE_KEYS_LIMIT } from './productSaves'
import { isShopSelling, PURCHASABLE_PRODUCTS_VIEW, type PurchasableNonNull } from './purchasable'
import { directoryItem, sellerItem, type ShopItem } from './shopItem'

// Track 3d: the shopper's Saved Items page. The saves are read as the shopper
// (RLS: their own rows only). The items are read with the service role through
// the same public filters as the Shop: a seller item must be in the purchasable
// view, a directory item listed by a listed brand. A save whose item the Shop
// no longer shows is counted, not shown. Any read error throws, and the page
// shows its Couldn't Load state.

type UserClient = Awaited<ReturnType<typeof createClient>>

export interface SavedItems {
  items: ShopItem[]
  gone: number
}

const DIRECTORY_CARD_SELECT =
  'id, name, global_slug, department, image_path, price_low_cents, price_high_cents, created_at, directory_brands!inner(name, city, status, slug)'

export async function loadSavedItems(supabase: UserClient, profileId: string): Promise<SavedItems> {
  const { data: rows, error } = await untyped(supabase)
    .from('product_saves')
    .select('product_id, directory_product_id')
    .eq('profile_id', profileId)
    .order('created_at', { ascending: false })
    .limit(SAVE_KEYS_LIMIT)
  if (error) throw new Error('saved items: saves')
  const saves = (rows ?? []) as Array<{ product_id: string | null; directory_product_id: string | null }>
  if (saves.length === 0) return { items: [], gone: 0 }

  const sellerIds = saves.map((r) => r.product_id).filter((id): id is string => Boolean(id))
  const directoryIds = saves.map((r) => r.directory_product_id).filter((id): id is string => Boolean(id))
  return inSaveOrder(keysFromRows(saves), await loadShopCards(sellerIds, directoryIds))
}

/**
 * Shop cards for these items, through the Shop's public filters: a seller item
 * must be in the purchasable view, a directory item listed by a listed brand.
 * Items the Shop no longer shows are left out. In no set order. Ticket 404's
 * Keep Shopping reads its cards here too.
 */
export async function loadShopCards(sellerIds: readonly string[], directoryIds: readonly string[]): Promise<ShopItem[]> {
  const db = createServiceClient()

  const sellerRead = async (): Promise<ShopItem[]> => {
    if (sellerIds.length === 0 || !isShopSelling()) return []
    const { data, error: e } = await db
      .from(PURCHASABLE_PRODUCTS_VIEW)
      .select(
        'id, name, global_slug, department, cover_image_url, min_price_cents, compare_at_price_cents, shipping_options, product_kind, created_at, listing_id, listings!inner(name, cities!listings_city_id_fkey(name))'
      )
      .in('id', [...sellerIds])
      .overrideTypes<Array<PurchasableNonNull>>()
    if (e) throw new Error('saved items: seller')
    return (data ?? []).map((r) => {
      const l = r.listings as unknown as { name: string; cities: { name: string } | null } | null
      return sellerItem(r, { name: l?.name ?? '', city: l?.cities?.name ?? null })
    })
  }
  const directoryRead = async (): Promise<ShopItem[]> => {
    if (directoryIds.length === 0) return []
    const { data, error: e } = await db
      .from('directory_products')
      .select(DIRECTORY_CARD_SELECT)
      .eq('status', 'listed')
      .eq('directory_brands.status', 'listed')
      .in('id', [...directoryIds])
    if (e) throw new Error('saved items: directory')
    return (data ?? []).map((r) => directoryItem(r, resolveMediaPath(r.image_path)))
  }

  const [seller, directory] = await Promise.all([sellerRead(), directoryRead()])
  return [...seller, ...directory]
}

