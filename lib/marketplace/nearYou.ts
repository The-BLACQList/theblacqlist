import 'server-only'

import { createServiceClient } from '@/lib/supabase/server'

import { loadAddToCartOptions } from './cart/catalog'
import { isShopSelling, PURCHASABLE_PRODUCTS_VIEW } from './purchasable'
import { loadShopCards } from './savedItems'
import { loadShipsBy, ShopHomeLoadError } from './shopHome'
import { cardPrice, productHref, sellerPrice, type ShopItem } from './shopItem'
import type { NearProduct, NearStockist, NearYouData } from './nearYouShared'

// =============================================================================
// Ticket 405 (round 8b "B, Mapped", founder 2026-12-18): Find It Near You's
// read. The newest approved stockist rows at active physical stores that have
// a point, with their products through the Shop's public filters (a seller
// item in the purchasable view, a directory item listed by a listed brand).
// The page is cached for everyone, so the browser narrows the rows to the
// shopper's stores (nearYouShared.ts). A seller item that ships also carries
// its price, Ships By and, when it has one option, the variant Add to Cart
// adds. Any failed read throws, like the rest of the Shop home.
// =============================================================================

/** Stockist rows read, at most. */
export const NEAR_YOU_ROWS = 200

type Service = ReturnType<typeof createServiceClient>

interface StoreJoin {
  id: string
  name: string
  address: string | null
  city: string | null
  state: string | null
  zip: string | null
  lat: number | null
  lng: number | null
}

export async function loadNearYou(now: Date = new Date()): Promise<NearYouData> {
  const db = createServiceClient()
  const { data, error } = await db
    .from('stockists')
    .select(
      'id, marketplace_product_id, directory_product_id, brand_updated_at, reported_missing_at, created_at, stores!inner(id, name, kind, status, address, city, state, zip, lat, lng)'
    )
    .eq('status', 'approved')
    .eq('stores.status', 'active')
    .eq('stores.kind', 'physical')
    .not('stores.lat', 'is', null)
    .not('stores.lng', 'is', null)
    .order('created_at', { ascending: false })
    .limit(NEAR_YOU_ROWS)
  if (error) throw new ShopHomeLoadError('near you')

  const rows = (data ?? []).flatMap((r) => {
    const s = r.stores as unknown as StoreJoin | null
    const productId = r.marketplace_product_id ?? r.directory_product_id
    if (!s || !productId) return []
    return [{ row: r, store: s, productId, seller: r.marketplace_product_id !== null }]
  })
  if (rows.length === 0) return { products: [], stockists: [] }

  const sellerIds = [...new Set(rows.filter((r) => r.seller).map((r) => r.productId))]
  const directoryIds = [...new Set(rows.filter((r) => !r.seller).map((r) => r.productId))]
  const cards = await loadShopCards(sellerIds, directoryIds)
  const byId = new Map(cards.map((c) => [c.id, c]))
  const ships = await loadShips(db, cards, now)

  const seen = new Set<string>()
  const products: NearProduct[] = []
  const stockists: NearStockist[] = []
  for (const { row, store, productId } of rows) {
    const item = byId.get(productId)
    if (!item) continue
    stockists.push({
      stockistId: row.id,
      productId,
      brandUpdatedAt: row.brand_updated_at,
      reportedAt: row.reported_missing_at,
      store: { id: store.id, name: store.name, street: store.address, city: store.city, state: store.state, zip: store.zip, lat: store.lat, lng: store.lng },
    })
    if (seen.has(productId)) continue
    seen.add(productId)
    products.push({
      id: item.id,
      kind: item.kind,
      href: productHref(item.slug),
      name: item.name,
      brand: item.brand,
      photo: item.imageUrl,
      priceText: cardPrice(item)?.now ?? null,
      ships: ships.get(item.id) ?? null,
    })
  }
  return { products, stockists }
}

/** The Ships to You row for seller items that ship and can go in the cart now. */
async function loadShips(db: Service, cards: readonly ShopItem[], now: Date): Promise<Map<string, NearProduct['ships']>> {
  const shipping = cards.filter((c) => c.kind === 'seller' && c.how.kind === 'ships')
  const out = new Map<string, NearProduct['ships']>()
  if (shipping.length === 0 || !isShopSelling()) return out
  const { data, error } = await db
    .from(PURCHASABLE_PRODUCTS_VIEW)
    .select('id, shipping_profile_id')
    .in(
      'id',
      shipping.map((c) => c.id)
    )
  if (error) throw new ShopHomeLoadError('near you shipping')
  const profiles = (data ?? []).flatMap((r) => (r.id ? [{ id: r.id, shipping_profile_id: r.shipping_profile_id }] : []))
  const [shipsBy, options] = await Promise.all([
    loadShipsBy(db, profiles, shipping, now),
    Promise.all(shipping.map((c) => loadAddToCartOptions(db, c.id))),
  ])
  shipping.forEach((c, i) => {
    const opts = options[i]!
    if (opts.length === 0 || c.how.kind !== 'ships') return
    out.set(c.id, {
      priceText: sellerPrice(c.how.cents),
      shipsBy: shipsBy[c.id] ?? null,
      variantId: opts.length === 1 ? opts[0]!.variantId : null,
    })
  })
  return out
}
