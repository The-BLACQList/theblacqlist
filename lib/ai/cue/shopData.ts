import 'server-only'

import { resolveMediaPath, resolveRemoteImage } from '@/lib/listings/coverImage'
import { parseWeeklyHours } from '@/lib/listings/hours'
import type { LatLng } from '@/lib/map/distance'
import { loadCartCatalog } from '@/lib/marketplace/cart/catalog'
import { isShopSelling, PURCHASABLE_PRODUCTS_VIEW, type PurchasableNonNull } from '@/lib/marketplace/purchasable'
import { DEPARTMENT_LABELS, isProductDepartment } from '@/lib/marketplace/departments'
import { sellerHow } from '@/lib/marketplace/shopItem'
import { createServiceClient } from '@/lib/supabase/server'

import { wordSet, type CatalogItem, type ListShop, type ListVariant, type ProductHow } from './shopList'

// =============================================================================
// Ticket 218: the catalog Shop My List and search_products match against,
// read once per list check (or once per chat turn that searches products).
//
//   * Seller items: the purchasable view only (221, amended 2026-11-13), and
//     none until the cart is on. Variants with stock after open holds, read
//     through the cart's own catalog so the list and the cart agree.
//   * Directory items: listed rows of listed brands.
//   * Stockists: approved rows at active stores, with the brand's date.
//   * Pickup: the shop's point and weekly hours, for Near You.
//
// Public fields only leave this file. Any failed read throws ShopCatalogError;
// the caller decides what the shopper sees. The catalog is small today, so it
// is read whole (CATALOG_LIMIT each kind); a search index is a later ticket.
// =============================================================================

export const CATALOG_LIMIT = 1000
const IN_CHUNK = 150

export class ShopCatalogError extends Error {
  constructor(part: string) {
    super(`shopData: ${part} read failed`)
    this.name = 'ShopCatalogError'
  }
}

type Service = ReturnType<typeof createServiceClient>
type ListingRef = { name: string; slug: string } | null
type BrandRef = { name: string } | null

function chunks<T>(list: readonly T[]): T[][] {
  const out: T[][] = []
  for (let i = 0; i < list.length; i += IN_CHUNK) out.push(list.slice(i, i + IN_CHUNK))
  return out
}

function point(lat: unknown, lng: unknown): LatLng | null {
  return typeof lat === 'number' && typeof lng === 'number' ? { lat, lng } : null
}

function deptLabel(d: string | null): string | null {
  return isProductDepartment(d) ? DEPARTMENT_LABELS[d] : null
}

/** One product's approved stockists at active stores, by store id. */
interface Stocked {
  /** store id → brand_updated_at, for the matcher's tags. */
  dates: Map<string, string | null>
  /** store id → the stockist row and its report date (407: Tell Us It's Not There). */
  rows: Map<string, { id: string; reportedAt: string | null }>
}

/** Approved stockists at active stores: product id → its rows by store. */
async function loadStockists(
  db: Service,
  column: 'marketplace_product_id' | 'directory_product_id',
  ids: string[]
): Promise<Map<string, Stocked>> {
  const out = new Map<string, Stocked>()
  for (const part of chunks(ids)) {
    const { data, error } = await db
      .from('stockists')
      .select(`id, store_id, brand_updated_at, reported_missing_at, ${column}, stores!inner(status)`)
      .in(column, part)
      .eq('status', 'approved')
      .eq('stores.status', 'active')
    if (error) throw new ShopCatalogError('stockists')
    for (const row of (data ?? []) as Array<Record<string, unknown>>) {
      const productId = row[column] as string | null
      if (!productId) continue
      const m = out.get(productId) ?? { dates: new Map(), rows: new Map() }
      const storeId = row.store_id as string
      m.dates.set(storeId, (row.brand_updated_at as string | null) ?? null)
      m.rows.set(storeId, { id: row.id as string, reportedAt: (row.reported_missing_at as string | null) ?? null })
      out.set(productId, m)
    }
  }
  return out
}

async function loadShopPlaces(
  db: Service,
  listingIds: string[]
): Promise<Map<string, { point: LatLng | null; hours: ListShop['hours'] }>> {
  const out = new Map<string, { point: LatLng | null; hours: ListShop['hours'] }>()
  for (const part of chunks(listingIds)) {
    const { data, error } = await db
      .from('listing_details_business')
      .select('listing_id, lat, lng, hours')
      .in('listing_id', part)
    if (error) throw new ShopCatalogError('shop places')
    for (const r of data ?? []) {
      out.set(r.listing_id, { point: point(r.lat, r.lng), hours: parseWeeklyHours(r.hours) })
    }
  }
  return out
}

async function loadSellerItems(db: Service): Promise<CatalogItem[]> {
  if (!isShopSelling()) return []
  const { data, error } = await db
    .from(PURCHASABLE_PRODUCTS_VIEW)
    .select(
      'id, name, global_slug, department, product_type, cover_image_url, min_price_cents, shipping_options, product_kind, listing_id, listings!inner(name, slug)'
    )
    .order('created_at', { ascending: false })
    .limit(CATALOG_LIMIT)
    .overrideTypes<Array<PurchasableNonNull>>()
  if (error) throw new ShopCatalogError('seller items')
  const rows = data ?? []
  if (rows.length === 0) return []

  const ids = rows.map((r) => r.id)
  const variantIds: string[] = []
  for (const part of chunks(ids)) {
    const { data: v, error: vErr } = await db
      .from('product_variants')
      .select('id')
      .in('product_id', part)
      .eq('is_active', true)
    if (vErr) throw new ShopCatalogError('variants')
    for (const r of v ?? []) variantIds.push(r.id)
  }

  const pickupListings = [
    ...new Set(rows.filter((r) => r.shipping_options === 'pickup' || r.shipping_options === 'both').map((r) => r.listing_id)),
  ]
  let cart
  try {
    cart = await loadCartCatalog(db, variantIds)
  } catch {
    throw new ShopCatalogError('stock')
  }
  const [stocked, places] = await Promise.all([
    loadStockists(db, 'marketplace_product_id', ids),
    loadShopPlaces(db, pickupListings),
  ])

  const variantsByProduct = new Map<string, ListVariant[]>()
  for (const v of cart.variants.values()) {
    if (!v.isActive || !v.productPurchasable || v.priceCents === null) continue
    if (v.available !== null && v.available <= 0) continue
    const list = variantsByProduct.get(v.productId) ?? []
    list.push({ id: v.variantId, label: v.optionsLabel, priceCents: v.priceCents, available: v.available })
    variantsByProduct.set(v.productId, list)
  }

  const out: CatalogItem[] = []
  for (const r of rows) {
    const variants = (variantsByProduct.get(r.id) ?? []).sort((a, b) => a.priceCents - b.priceCents)
    if (variants.length === 0) continue
    const listing = r.listings as unknown as ListingRef
    const how = sellerHow(r).kind as ProductHow
    const pickup = r.shipping_options === 'pickup' || r.shipping_options === 'both'
    const place = pickup ? places.get(r.listing_id) : undefined
    const brand = listing?.name ?? ''
    out.push({
      product: {
        kind: 'seller',
        id: r.id,
        slug: r.global_slug,
        name: r.name,
        brand,
        department: isProductDepartment(r.department) ? r.department : null,
        imageUrl: resolveRemoteImage(r.cover_image_url)?.src ?? null,
        how,
        priceCents: variants[0]!.priceCents,
        lowCents: null,
        highCents: null,
        variants,
        shop: listing
          ? { id: r.listing_id, name: listing.name, href: `/vendors/${listing.slug}`, hours: place?.hours ?? null }
          : null,
      },
      nameWords: wordSet(r.name, brand),
      otherWords: wordSet(r.product_type, deptLabel(r.department)),
      stockists: stocked.get(r.id)?.dates ?? new Map(),
      stockistRows: stocked.get(r.id)?.rows,
      pickupPoint: place?.point ?? null,
      pickup,
    })
  }
  return out
}

async function loadDirectoryItems(db: Service): Promise<CatalogItem[]> {
  const { data, error } = await db
    .from('directory_products')
    .select(
      'id, name, global_slug, department, product_type, image_path, price_low_cents, price_high_cents, directory_brands!inner(name, status)'
    )
    .eq('status', 'listed')
    .eq('directory_brands.status', 'listed')
    .order('created_at', { ascending: false })
    .limit(CATALOG_LIMIT)
  if (error) throw new ShopCatalogError('directory items')
  const rows = data ?? []
  if (rows.length === 0) return []
  const stocked = await loadStockists(
    db,
    'directory_product_id',
    rows.map((r) => r.id)
  )
  return rows.map((r) => {
    const brand = (r.directory_brands as unknown as BrandRef)?.name ?? ''
    return {
      product: {
        kind: 'directory' as const,
        id: r.id,
        slug: r.global_slug,
        name: r.name,
        brand,
        department: isProductDepartment(r.department) ? r.department : null,
        imageUrl: resolveMediaPath(r.image_path),
        how: 'stores' as const,
        priceCents: null,
        lowCents: r.price_low_cents,
        highCents: r.price_high_cents,
        variants: [],
        shop: null,
      },
      nameWords: wordSet(r.name, brand),
      otherWords: wordSet(r.product_type, deptLabel(r.department)),
      stockists: stocked.get(r.id)?.dates ?? new Map(),
      stockistRows: stocked.get(r.id)?.rows,
      pickupPoint: null,
      pickup: false,
    }
  })
}

/** Everything a list check can match. Throws ShopCatalogError on a failed read. */
export async function loadShopCatalog(db: Service = createServiceClient()): Promise<CatalogItem[]> {
  const [seller, directory] = await Promise.all([loadSellerItems(db), loadDirectoryItems(db)])
  return [...seller, ...directory]
}
