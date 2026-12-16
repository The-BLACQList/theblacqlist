import 'server-only'

import { resolveMediaPath } from '@/lib/listings/coverImage'
import { createServiceClient } from '@/lib/supabase/server'

import { isProductDepartment, type ProductDepartment } from './departments'
import { groupMakersByCity, withoutShown, type MakerCity } from './makersByCity'
import { loadShopProducts } from './productSearch'
import { isShopSelling, PURCHASABLE_PRODUCTS_VIEW, type PurchasableNonNull } from './purchasable'
import { sellerItem, type ShopItem } from './shopItem'

// =============================================================================
// Ticket 215: the Shop home's rows (R7-1 B, founder 2026-12-11).
//
//   1. Best Sellers in Grocery & Pantry: seller items, most units sold in paid
//      orders first. Until anything in the department has sold, the row is
//      called "New in Grocery & Pantry" and runs newest first, so the title
//      never claims sales we don't have.
//   2. Shops to Know: the storefronts with the most items for sale now.
//   3. At Stores Near You: directory items, brands we list but don't sell.
//
// Track 3 (C base, B on top) adds New in the Shop (the newest items not
// already in a row above it) and Makers by City (seller shops and directory
// brands grouped by their city).
//
// Seller items come from the purchasable view only (ticket 221), so a sold-out
// item never shows, and none show until the cart is on. Every read uses the
// service client, so it filters "listed" on directory rows itself, as RLS
// would. Any failed read throws: the (index) error boundary shows "We couldn't
// load this just now", and a cached page stays up while it revalidates.
// =============================================================================

export const ROW_SIZE = 5
export const SHOPS_TO_KNOW = 3
export const FEATURED_DEPARTMENT: ProductDepartment = 'grocery_pantry'

/** Order statuses that count as sold. */
const SOLD_STATUSES = ['paid', 'partially_refunded'] as const

export interface ShopTile {
  id: string
  slug: string
  name: string
  city: string | null
  coverUrl: string | null
  logoUrl: string | null
  itemCount: number
}

export interface ShopHome {
  featured: { title: string; department: ProductDepartment; items: ShopItem[] }
  shops: ShopTile[]
  atStores: ShopItem[]
  newest: ShopItem[]
  cities: MakerCity[]
}

export class ShopHomeLoadError extends Error {
  constructor(part: string) {
    super(`shopHome: ${part} read failed`)
    this.name = 'ShopHomeLoadError'
  }
}

type Service = ReturnType<typeof createServiceClient>
type CityRef = { name: string } | null
type ListingRef = { name: string; slug: string; cities: CityRef } | null

/** Units sold per product, from paid orders. */
export function unitsSold(rows: ReadonlyArray<{ product_id: string | null; quantity: number }>): Map<string, number> {
  const sold = new Map<string, number>()
  for (const r of rows) {
    if (!r.product_id) continue
    sold.set(r.product_id, (sold.get(r.product_id) ?? 0) + r.quantity)
  }
  return sold
}

/**
 * Best sellers first, newest first among equals. The title says "Best Sellers"
 * only when at least one item has sold.
 */
export function rankFeatured<T extends { id: string; createdAt: string }>(
  items: readonly T[],
  sold: ReadonlyMap<string, number>,
  label: string
): { title: string; items: T[] } {
  const anySold = items.some((i) => (sold.get(i.id) ?? 0) > 0)
  const ranked = [...items].sort(
    (a, b) => (sold.get(b.id) ?? 0) - (sold.get(a.id) ?? 0) || b.createdAt.localeCompare(a.createdAt)
  )
  return {
    title: anySold ? `Best Sellers in ${label}` : `New in ${label}`,
    items: ranked.slice(0, ROW_SIZE),
  }
}

/** Listing ids by how many items each has for sale, most first, ties by id for a stable order. */
export function shopsByItemCount(rows: ReadonlyArray<{ listing_id: string | null }>, limit: number): Array<[string, number]> {
  const counts = new Map<string, number>()
  for (const r of rows) if (r.listing_id) counts.set(r.listing_id, (counts.get(r.listing_id) ?? 0) + 1)
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit)
}

async function loadFeatured(db: Service, label: string): Promise<ShopHome['featured']> {
  const empty = { title: `New in ${label}`, department: FEATURED_DEPARTMENT, items: [] }
  if (!isShopSelling()) return empty

  const { data, error } = await db
    .from(PURCHASABLE_PRODUCTS_VIEW)
    .select(
      'id, name, global_slug, department, cover_image_url, min_price_cents, compare_at_price_cents, shipping_options, product_kind, created_at, listing_id, listings!inner(name, slug, cities!listings_city_id_fkey(name))'
    )
    .eq('department', FEATURED_DEPARTMENT)
    .order('created_at', { ascending: false })
    .limit(40)
    .overrideTypes<Array<PurchasableNonNull & { created_at: string }>>()
  if (error) throw new ShopHomeLoadError('featured')
  const rows = data ?? []
  if (rows.length === 0) return empty

  const { data: soldRows, error: soldError } = await db
    .from('order_items')
    .select('product_id, quantity, orders!inner(status)')
    .in(
      'product_id',
      rows.map((r) => r.id)
    )
    .in('orders.status', [...SOLD_STATUSES])
  if (soldError) throw new ShopHomeLoadError('sales')

  const items = rows.map((r) => {
    const listing = r.listings as unknown as ListingRef
    return { ...sellerItem(r, { name: listing?.name ?? '', city: listing?.cities?.name ?? null }), createdAt: r.created_at }
  })

  const ranked = rankFeatured(items, unitsSold(soldRows ?? []), label)
  return {
    title: ranked.title,
    department: FEATURED_DEPARTMENT,
    items: ranked.items,
  }
}

async function loadShops(db: Service): Promise<ShopTile[]> {
  if (!isShopSelling()) return []
  const { data, error } = await db.from(PURCHASABLE_PRODUCTS_VIEW).select('listing_id').limit(2000)
  if (error) throw new ShopHomeLoadError('shops')
  const top = shopsByItemCount(data ?? [], SHOPS_TO_KNOW)
  if (top.length === 0) return []

  const { data: listings, error: listingError } = await db
    .from('listings')
    .select('id, name, slug, cover_image_path, logo_path, cities!listings_city_id_fkey(name)')
    .in(
      'id',
      top.map(([id]) => id)
    )
  if (listingError) throw new ShopHomeLoadError('shop pages')

  const byId = new Map((listings ?? []).map((l) => [l.id, l]))
  return top.flatMap(([id, itemCount]) => {
    const l = byId.get(id)
    if (!l) return []
    const city = l.cities as unknown as CityRef
    return [
      {
        id,
        slug: l.slug,
        name: l.name,
        city: city?.name ?? null,
        coverUrl: resolveMediaPath(l.cover_image_path),
        logoUrl: resolveMediaPath(l.logo_path),
        itemCount,
      },
    ]
  })
}

async function loadAtStores(db: Service): Promise<ShopItem[]> {
  const { data, error } = await db
    .from('directory_products')
    .select(
      'id, name, global_slug, department, image_path, price_low_cents, price_high_cents, created_at, directory_brands!inner(name, city, status)'
    )
    .eq('status', 'listed')
    .eq('directory_brands.status', 'listed')
    .order('created_at', { ascending: false })
    .limit(ROW_SIZE)
  if (error) throw new ShopHomeLoadError('directory')

  return (data ?? []).map((r) => {
    const brand = r.directory_brands as unknown as { name: string; city: string | null }
    return {
      kind: 'directory',
      id: r.id,
      slug: r.global_slug,
      name: r.name,
      department: isProductDepartment(r.department) ? r.department : null,
      imageUrl: resolveMediaPath(r.image_path),
      brand: brand.name,
      city: brand.city,
      how: { kind: 'stores', lowCents: r.price_low_cents, highCents: r.price_high_cents },
      createdAt: r.created_at,
    }
  })
}

async function loadMakerCities(db: Service): Promise<MakerCity[]> {
  const sellerRead = isShopSelling()
    ? db.from(PURCHASABLE_PRODUCTS_VIEW).select('listings!inner(name, cities!listings_city_id_fkey(name))').limit(2000)
    : null
  const directoryRead = db
    .from('directory_products')
    .select('directory_brands!inner(name, city, status)')
    .eq('status', 'listed')
    .eq('directory_brands.status', 'listed')
    .limit(2000)
  const [seller, directory] = await Promise.all([sellerRead, directoryRead])
  if (seller?.error || directory.error) throw new ShopHomeLoadError('cities')
  const rows = [
    ...(seller?.data ?? []).map((r) => {
      const l = r.listings as unknown as { name: string; cities: CityRef } | null
      return { maker: l?.name ?? '', city: l?.cities?.name ?? null }
    }),
    ...(directory.data ?? []).map((r) => {
      const b = r.directory_brands as unknown as { name: string; city: string | null } | null
      return { maker: b?.name ?? '', city: b?.city ?? null }
    }),
  ]
  return groupMakersByCity(rows)
}

/** Everything the Shop home shows. Throws ShopHomeLoadError when a read fails. */
export async function loadShopHome(label: string): Promise<ShopHome> {
  const db = createServiceClient()
  const [featured, shops, atStores, latest, cities] = await Promise.all([
    loadFeatured(db, label),
    loadShops(db),
    loadAtStores(db),
    loadShopProducts({ limit: ROW_SIZE * 3 }),
    loadMakerCities(db),
  ])
  const newest = withoutShown(latest, [...featured.items, ...atStores], ROW_SIZE)
  return { featured, shops, atStores, newest, cities }
}
