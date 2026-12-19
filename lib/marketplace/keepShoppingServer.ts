import 'server-only'

import { untyped } from '@/lib/actions/saved-lists/shared'
import type { createClient } from '@/lib/supabase/server'

import { keepShoppingKeys, KEEP_SHOPPING_SIZE, type KeepShoppingRow } from './keepShopping'
import { inSaveOrder } from './productSaves'
import { loadShopCards } from './savedItems'
import type { ShopItem } from './shopItem'

// Ticket 404: the reads behind Keep Shopping. Saves and orders are read as the
// shopper, so RLS keeps them to their own rows; the cards come through the
// Shop's public filters (loadShopCards), so an item the Shop no longer shows
// is left out. Reads a few more than the row needs, so a gone item doesn't
// leave it short.

type UserClient = Awaited<ReturnType<typeof createClient>>

const READ = 30
const PAID = ['paid', 'partially_refunded'] as const

export async function loadKeepShopping(supabase: UserClient, profileId: string): Promise<ShopItem[]> {
  const [saves, orders] = await Promise.all([
    untyped(supabase)
      .from('product_saves')
      .select('product_id, directory_product_id, created_at')
      .eq('profile_id', profileId)
      .order('created_at', { ascending: false })
      .limit(READ),
    supabase
      .from('orders')
      .select('created_at, order_items(product_id)')
      .eq('profile_id', profileId)
      .in('status', [...PAID])
      .order('created_at', { ascending: false })
      .limit(READ),
  ])
  if (saves.error) throw new Error('keep shopping: saves')
  if (orders.error) throw new Error('keep shopping: orders')

  const rows: KeepShoppingRow[] = []
  for (const s of (saves.data ?? []) as Array<{ product_id: string | null; directory_product_id: string | null; created_at: string }>) {
    if (s.product_id) rows.push({ kind: 'seller', id: s.product_id, at: s.created_at })
    else if (s.directory_product_id) rows.push({ kind: 'directory', id: s.directory_product_id, at: s.created_at })
  }
  for (const o of (orders.data ?? []) as Array<{ created_at: string; order_items: Array<{ product_id: string | null }> | null }>) {
    for (const i of o.order_items ?? []) if (i.product_id) rows.push({ kind: 'seller', id: i.product_id, at: o.created_at })
  }
  if (rows.length === 0) return []

  const keys = keepShoppingKeys(rows, READ)
  const want = (kind: KeepShoppingRow['kind']) => [...new Set(rows.filter((r) => r.kind === kind).map((r) => r.id))]
  const cards = await loadShopCards(want('seller'), want('directory'))
  return inSaveOrder(keys, cards).items.slice(0, KEEP_SHOPPING_SIZE)
}
