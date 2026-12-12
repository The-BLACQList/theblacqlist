import 'server-only'

import { resolveMediaPath } from '@/lib/listings/coverImage'
import type { LatLng } from '@/lib/map/distance'
import { createServiceClient } from '@/lib/supabase/server'

import type { DeptItem } from './departmentFilters'
import { isProductDepartment, type ProductDepartment } from './departments'
import { isShopSelling, PURCHASABLE_PRODUCTS_VIEW, type PurchasableNonNull } from './purchasable'
import { sellerHow } from './shopItem'

// =============================================================================
// Ticket 216: everything one department page shows, read once. The filters,
// counts and sort then run on this list (lib/marketplace/departmentFilters.ts),
// on the server for the first render and in the browser after that.
//
//   * Seller items come from the purchasable view only (221, amended
//     2026-11-13), so a sold-out, unapproved or suspended item is never in a
//     count. None show until the cart is on.
//   * Directory items: listed rows of listed brands, as RLS would allow (the
//     service client reads past RLS, so the filter is written out here).
//   * Stockists: approved rows at active physical stores. They feed In Your
//     Stores (by store id) and Near You (by the store's point).
//   * Near You also counts a seller item with pickup, at its shop's point.
//
// Any failed read throws DepartmentLoadError; the route's error boundary
// shows Try Again.
// =============================================================================

/** The most of each kind one page reads. */
export const DEPARTMENT_ITEM_LIMIT = 500

/** Ids per `.in()` filter, to keep the request URL short. */
const IN_CHUNK = 150

export class DepartmentLoadError extends Error {
  constructor(part: string) {
    super(`departmentPage: ${part} read failed`)
    this.name = 'DepartmentLoadError'
  }
}

type Service = ReturnType<typeof createServiceClient>
type ListingRef = { name: string; slug: string; cities: { name: string } | null } | null
type BrandRef = { id: string; name: string; city: string | null } | null
type StoreRef = { lat: number | null; lng: number | null; kind: string; status: string } | null

function chunks<T>(list: readonly T[]): T[][] {
  const out: T[][] = []
  for (let i = 0; i < list.length; i += IN_CHUNK) out.push(list.slice(i, i + IN_CHUNK))
  return out
}

function point(lat: number | null | undefined, lng: number | null | undefined): LatLng | null {
  return typeof lat === 'number' && typeof lng === 'number' ? { lat, lng } : null
}

interface Stocked {
  storeIds: string[]
  places: LatLng[]
}

/** Approved stockists at active physical stores, by product id. */
async function loadStockists(
  db: Service,
  column: 'marketplace_product_id' | 'directory_product_id',
  ids: string[]
): Promise<Map<string, Stocked>> {
  const out = new Map<string, Stocked>()
  for (const part of chunks(ids)) {
    const { data, error } = await db
      .from('stockists')
      .select(`store_id, ${column}, stores!inner(lat, lng, kind, status)`)
      .in(column, part)
      .eq('status', 'approved')
      .eq('stores.kind', 'physical')
      .eq('stores.status', 'active')
    if (error) throw new DepartmentLoadError('stockists')
    for (const row of (data ?? []) as Array<Record<string, unknown>>) {
      const productId = row[column] as string | null
      if (!productId) continue
      const store = row.stores as StoreRef
      const entry = out.get(productId) ?? { storeIds: [], places: [] }
      entry.storeIds.push(row.store_id as string)
      const p = point(store?.lat, store?.lng)
      if (p) entry.places.push(p)
      out.set(productId, entry)
    }
  }
  return out
}

/** The shop's point for each listing, for pickup items. */
async function loadShopPoints(db: Service, listingIds: string[]): Promise<Map<string, LatLng>> {
  const out = new Map<string, LatLng>()
  for (const part of chunks(listingIds)) {
    const { data, error } = await db.from('listing_details_business').select('listing_id, lat, lng').in('listing_id', part)
    if (error) throw new DepartmentLoadError('shop points')
    for (const r of data ?? []) {
      const p = point(r.lat, r.lng)
      if (p) out.set(r.listing_id, p)
    }
  }
  return out
}

async function loadSellerItems(db: Service, department: ProductDepartment): Promise<DeptItem[]> {
  if (!isShopSelling()) return []
  const { data, error } = await db
    .from(PURCHASABLE_PRODUCTS_VIEW)
    .select(
      'id, name, global_slug, department, product_type, cover_image_url, min_price_cents, shipping_options, product_kind, created_at, listing_id, listings!inner(name, slug, cities!listings_city_id_fkey(name))'
    )
    .eq('department', department)
    .order('created_at', { ascending: false })
    .limit(DEPARTMENT_ITEM_LIMIT)
    .overrideTypes<Array<PurchasableNonNull & { created_at: string }>>()
  if (error) throw new DepartmentLoadError('seller items')
  const rows = data ?? []
  if (rows.length === 0) return []

  const pickupListings = [
    ...new Set(rows.filter((r) => r.shipping_options === 'pickup' || r.shipping_options === 'both').map((r) => r.listing_id)),
  ]
  const [stocked, shops] = await Promise.all([
    loadStockists(
      db,
      'marketplace_product_id',
      rows.map((r) => r.id)
    ),
    loadShopPoints(db, pickupListings),
  ])

  return rows.map((r) => {
    const listing = r.listings as unknown as ListingRef
    const how = sellerHow(r)
    const s = stocked.get(r.id)
    const pickup = r.shipping_options === 'pickup' || r.shipping_options === 'both' ? shops.get(r.listing_id) : undefined
    return {
      item: {
        kind: 'seller',
        id: r.id,
        slug: r.global_slug,
        name: r.name,
        department: isProductDepartment(r.department) ? r.department : null,
        imageUrl: r.cover_image_url,
        brand: listing?.name ?? '',
        city: listing?.cities?.name ?? null,
        how,
      },
      type: r.product_type,
      createdAt: r.created_at,
      lowCents: r.min_price_cents,
      highCents: r.min_price_cents,
      brandKey: `seller:${r.listing_id}`,
      ships: how.kind === 'ships',
      digital: how.kind === 'download',
      storeIds: s?.storeIds ?? [],
      places: [...(s?.places ?? []), ...(pickup ? [pickup] : [])],
    }
  })
}

async function loadDirectoryItems(db: Service, department: ProductDepartment): Promise<DeptItem[]> {
  const { data, error } = await db
    .from('directory_products')
    .select(
      'id, name, global_slug, department, product_type, image_path, price_low_cents, price_high_cents, created_at, directory_brands!inner(id, name, city, status)'
    )
    .eq('department', department)
    .eq('status', 'listed')
    .eq('directory_brands.status', 'listed')
    .order('created_at', { ascending: false })
    .limit(DEPARTMENT_ITEM_LIMIT)
  if (error) throw new DepartmentLoadError('directory items')
  const rows = data ?? []
  if (rows.length === 0) return []

  const stocked = await loadStockists(
    db,
    'directory_product_id',
    rows.map((r) => r.id)
  )

  return rows.map((r) => {
    const brand = r.directory_brands as unknown as BrandRef
    const s = stocked.get(r.id)
    return {
      item: {
        kind: 'directory',
        id: r.id,
        slug: r.global_slug,
        name: r.name,
        department: isProductDepartment(r.department) ? r.department : null,
        imageUrl: resolveMediaPath(r.image_path),
        brand: brand?.name ?? '',
        city: brand?.city ?? null,
        how: { kind: 'stores', lowCents: r.price_low_cents, highCents: r.price_high_cents },
      },
      type: r.product_type,
      createdAt: r.created_at,
      lowCents: r.price_low_cents,
      highCents: r.price_high_cents,
      brandKey: `directory:${brand?.id ?? r.id}`,
      ships: false,
      digital: false,
      storeIds: s?.storeIds ?? [],
      places: s?.places ?? [],
    }
  })
}

/** Every item in one department, sellers then directory. Throws DepartmentLoadError. */
export async function loadDepartment(department: ProductDepartment): Promise<DeptItem[]> {
  const db = createServiceClient()
  const [sellers, directory] = await Promise.all([loadSellerItems(db, department), loadDirectoryItems(db, department)])
  return [...sellers, ...directory]
}
