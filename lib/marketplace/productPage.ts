import 'server-only'

import { cache } from 'react'

import { resolveMediaPath, resolveRemoteImage, type ResolvedRemoteImage } from '@/lib/listings/coverImage'
import { loadCartCatalog } from '@/lib/marketplace/cart/catalog'
import { digitalFileExt } from '@/lib/marketplace/digitalFileTypes'
import type { SellerDisclosure } from '@/lib/marketplace/inform'
import { createServiceClient } from '@/lib/supabase/server'

import { isProductDepartment, type ProductDepartment } from './departments'
import { galleryRows } from './productCover'

export { galleryRows }
import type { BuyVariant, PageOnlineStore, PagePlace, PageStockist } from './productPageShared'
import { isShopSelling, PURCHASABLE_PRODUCTS_VIEW, type PurchasableNonNull } from './purchasable'
import { directoryItem, sellerItem, type ShopItem } from './shopItem'
import { vacationNote } from './shopSettings'

// =============================================================================
// Ticket 217: everything one product page shows, read once per request
// (React cache, so generateMetadata and the page share it).
//
// The slug resolves a seller item first, then a directory item (211 keeps the
// slugs unique across both):
//
//   * Seller item, while the cart is on (FEATURE_CART + FEATURE_MARKETPLACE_OPEN):
//       - in the purchasable view → the full page with the buy box;
//       - approved once but not purchasable now (sold out, hidden, the seller
//         paused) → "This Item Is No Longer Available", 200 and noindex, with
//         More from {shop}. Never a 404, so shared links keep working;
//       - never approved (a draft) → not shown at all, so a draft's name can't
//         leak. The slug then falls through to the directory.
//   * Directory item: a listed product of a listed brand.
//
// Reads use the service role (stock, reservations and the provenance of each
// photo are not public), so every public filter RLS would apply is written
// out here. A failed read throws ProductLoadError; error.tsx shows Try Again.
// =============================================================================

export class ProductLoadError extends Error {
  constructor(part: string) {
    super(`productPage: ${part} read failed`)
    this.name = 'ProductLoadError'
  }
}

type Service = ReturnType<typeof createServiceClient>

/** The most stockist rows one page reads. */
const STOCKIST_LIMIT = 300
/** More from {shop}. */
export const MORE_FROM_SHOP = 6
/** Track 3c: You May Also Like. */
export const ALSO_LIKE = 5

export interface GalleryImage {
  image: ResolvedRemoteImage
  alt: string
}

export interface ShopRef {
  listingId: string
  name: string
  slug: string
  city: string | null
}

export interface SellerPage {
  kind: 'seller'
  id: string
  slug: string
  name: string
  description: string | null
  department: ProductDepartment | null
  shop: ShopRef
  productKind: 'physical' | 'digital'
  /** marketplace_products.shipping_options: shipping, pickup, both or digital. */
  delivery: string
  images: GalleryImage[]
  variants: BuyVariant[]
  optionNames: { option1: string | null; option2: string | null }
  shipping: { base_cents: number; free_over_cents: number | null; processing_days_min: number; processing_days_max: number } | null
  returnPolicy: string | null
  returnNote: string | null
  formats: string[]
  disclosure: SellerDisclosure | null
  stockists: PageStockist[]
  pickup: PagePlace | null
  /** Track 3c: More From This Shop and You May Also Like. */
  more: ShopItem[]
  alsoLike: ShopItem[]
}

export interface UnavailablePage {
  kind: 'unavailable'
  id: string
  slug: string
  name: string
  shop: ShopRef
  more: ShopItem[]
  /** Shop round 2, 2e: the shop's away note while Vacation Mode is on. */
  away?: string | null
}

export interface DirectoryPage {
  kind: 'directory'
  id: string
  slug: string
  name: string
  sizeText: string | null
  description: string | null
  department: ProductDepartment | null
  image: ResolvedRemoteImage | null
  lowCents: number
  highCents: number
  brand: { name: string; slug: string; city: string | null; state: string | null; claimed: boolean; websiteUrl: string | null }
  stockists: PageStockist[]
  online: PageOnlineStore[]
  /** Track 3c: More From This Brand and You May Also Like. */
  more: ShopItem[]
  alsoLike: ShopItem[]
}

export type ProductPageData = SellerPage | UnavailablePage | DirectoryPage

// ─── Shared reads ────────────────────────────────────────────────────────────

type StoreJoin = {
  id: string
  name: string
  kind: string
  status: string
  url: string | null
  address: string | null
  city: string | null
  state: string | null
  zip: string | null
  lat: number | null
  lng: number | null
}

/** Approved stockists at active stores, physical and (when asked) online. */
async function loadStockists(
  db: Service,
  column: 'marketplace_product_id' | 'directory_product_id',
  id: string,
  withOnline: boolean
): Promise<{ physical: PageStockist[]; online: PageOnlineStore[] }> {
  const { data, error } = await db
    .from('stockists')
    .select('id, brand_updated_at, reported_missing_at, stores!inner(id, name, kind, status, url, address, city, state, zip, lat, lng)')
    .eq(column, id)
    .eq('status', 'approved')
    .eq('stores.status', 'active')
    .order('brand_updated_at', { ascending: false })
    .limit(STOCKIST_LIMIT)
  if (error) throw new ProductLoadError('stockists')
  const physical: PageStockist[] = []
  const online: PageOnlineStore[] = []
  for (const row of data ?? []) {
    const s = row.stores as unknown as StoreJoin | null
    if (!s) continue
    if (s.kind === 'physical') {
      physical.push({
        stockistId: row.id,
        brandUpdatedAt: row.brand_updated_at,
        reportedAt: row.reported_missing_at,
        store: { id: s.id, name: s.name, street: s.address, city: s.city, state: s.state, zip: s.zip, lat: s.lat, lng: s.lng },
      })
    } else if (withOnline && s.kind === 'online' && s.url?.startsWith('https://')) {
      online.push({ stockistId: row.id, storeId: s.id, name: s.name, url: s.url })
    }
  }
  return { physical, online }
}

type ListingJoin = { id: string; name: string; slug: string; cities: { name: string } | null } | null

function shopRef(listingId: string, l: ListingJoin): ShopRef {
  return { listingId, name: l?.name ?? 'The Shop', slug: l?.slug ?? '', city: l?.cities?.name ?? null }
}

/** Up to six purchasable items from one shop, newest first, as Shop cards. */
async function loadMoreFromShop(db: Service, shop: ShopRef, exceptId: string): Promise<ShopItem[]> {
  const { data, error } = await db
    .from(PURCHASABLE_PRODUCTS_VIEW)
    .select('id, name, global_slug, department, cover_image_url, min_price_cents, compare_at_price_cents, shipping_options, product_kind, created_at')
    .eq('listing_id', shop.listingId)
    .neq('id', exceptId)
    .order('created_at', { ascending: false })
    .limit(MORE_FROM_SHOP)
    .overrideTypes<Array<PurchasableNonNull>>()
  if (error) throw new ProductLoadError('more from shop')
  return (data ?? []).map((r) => sellerItem(r, shop))
}

const DIRECTORY_CARD_SELECT =
  'id, name, global_slug, department, image_path, price_low_cents, price_high_cents, created_at, directory_brands!inner(name, city, status, slug)'

/** Up to six listed items from one directory brand, newest first. */
async function loadMoreFromBrand(db: Service, brandSlug: string, exceptId: string): Promise<ShopItem[]> {
  const { data, error } = await db
    .from('directory_products')
    .select(DIRECTORY_CARD_SELECT)
    .eq('status', 'listed')
    .eq('directory_brands.status', 'listed')
    .eq('directory_brands.slug', brandSlug)
    .neq('id', exceptId)
    .order('created_at', { ascending: false })
    .limit(MORE_FROM_SHOP)
  if (error) throw new ProductLoadError('more from brand')
  return (data ?? []).map((r) => directoryItem(r, resolveMediaPath(r.image_path)))
}

/**
 * Track 3c: You May Also Like. Items in the same department from other shops
 * and brands: seller items first, then directory items, newest first. Nothing
 * from the shop or brand already shown in More From.
 */
async function loadAlsoLike(
  db: Service,
  department: ProductDepartment | null,
  except: { id: string; listingId?: string; brandSlug?: string }
): Promise<ShopItem[]> {
  if (!department) return []
  const sellerRead = async (): Promise<ShopItem[]> => {
    if (!isShopSelling()) return []
    let q = db
      .from(PURCHASABLE_PRODUCTS_VIEW)
      .select(
        'id, name, global_slug, department, cover_image_url, min_price_cents, compare_at_price_cents, shipping_options, product_kind, created_at, listing_id, listings!inner(name, cities!listings_city_id_fkey(name))'
      )
      .eq('department', department)
      .neq('id', except.id)
    if (except.listingId) q = q.neq('listing_id', except.listingId)
    const { data, error } = await q.order('created_at', { ascending: false }).limit(ALSO_LIKE).overrideTypes<Array<PurchasableNonNull>>()
    if (error) throw new ProductLoadError('also like')
    return (data ?? []).map((r) => {
      const l = r.listings as unknown as { name: string; cities: { name: string } | null } | null
      return sellerItem(r, { name: l?.name ?? '', city: l?.cities?.name ?? null })
    })
  }
  const directoryRead = async (): Promise<ShopItem[]> => {
    let q = db
      .from('directory_products')
      .select(DIRECTORY_CARD_SELECT)
      .eq('status', 'listed')
      .eq('directory_brands.status', 'listed')
      .eq('department', department)
      .neq('id', except.id)
    if (except.brandSlug) q = q.neq('directory_brands.slug', except.brandSlug)
    const { data, error } = await q.order('created_at', { ascending: false }).limit(ALSO_LIKE)
    if (error) throw new ProductLoadError('also like directory')
    return (data ?? []).map((r) => directoryItem(r, resolveMediaPath(r.image_path)))
  }
  try {
    const [seller, directory] = await Promise.all([sellerRead(), directoryRead()])
    return [...seller, ...directory].slice(0, ALSO_LIKE)
  } catch (err) {
    // A row to browse on, never a reason to lose the product page.
    console.error('[productPage] also like failed', err instanceof Error ? err.message : err)
    return []
  }
}

// ─── Seller items ────────────────────────────────────────────────────────────

async function loadSellerPage(db: Service, base: SellerBase): Promise<SellerPage> {
  const productKind = base.product_kind === 'digital' ? 'digital' : 'physical'
  const pickupOffered = base.shipping_options === 'pickup' || base.shipping_options === 'both'

  const [variantsRes, imagesRes, filesRes, sellerRes, profileRes, disclosureRes, stocked, pickupRes, more, alsoLike] = await Promise.all([
    db
      .from('product_variants')
      .select('id, option1_name, option1_value, option2_name, option2_value')
      .eq('product_id', base.id)
      .eq('is_active', true)
      .order('position', { ascending: true }),
    db
      .from('product_images')
      .select('kind, position, storage_path, alt, review_status, provenance')
      .eq('product_id', base.id)
      .eq('review_status', 'ok'),
    productKind === 'digital'
      ? db.from('product_files').select('filename').eq('product_id', base.id).eq('scan_status', 'clean')
      : Promise.resolve({ data: [] as { filename: string }[], error: null }),
    db.from('seller_accounts').select('return_policy, return_note').eq('listing_id', base.listing_id).maybeSingle(),
    base.shipping_profile_id && productKind === 'physical'
      ? db
          .from('shipping_profiles')
          .select('base_cents, free_over_cents, processing_days_min, processing_days_max')
          .eq('id', base.shipping_profile_id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    db.rpc('marketplace_seller_disclosure', { p_listing_id: base.listing_id }),
    loadStockists(db, 'marketplace_product_id', base.id, false),
    pickupOffered
      ? db
          .from('listing_details_business')
          .select('address_line_1, city_text, state, zip, lat, lng')
          .eq('listing_id', base.listing_id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    loadMoreFromShop(db, base.shop, base.id),
    loadAlsoLike(db, isProductDepartment(base.department) ? base.department : null, { id: base.id, listingId: base.listing_id }),
  ])
  if (variantsRes.error) throw new ProductLoadError('variants')
  if (imagesRes.error) throw new ProductLoadError('images')
  if (filesRes.error) throw new ProductLoadError('files')
  if (sellerRes.error) throw new ProductLoadError('seller')
  if (profileRes.error) throw new ProductLoadError('shipping')
  if (pickupRes.error) throw new ProductLoadError('pickup')
  // The INFORM block is a legal duty above $20k a year: a failed read is a
  // failed page, never a page without it.
  if (disclosureRes.error) throw new ProductLoadError('disclosure')

  const variantRows = variantsRes.data ?? []
  let catalog
  try {
    catalog = await loadCartCatalog(
      db,
      variantRows.map((v) => v.id)
    )
  } catch {
    throw new ProductLoadError('stock')
  }
  const variants: BuyVariant[] = variantRows.flatMap((v) => {
    const c = catalog.variants.get(v.id)
    if (!c || c.priceCents === null) return []
    return [{ id: v.id, option1: v.option1_value, option2: v.option2_value, label: c.optionsLabel, priceCents: c.priceCents, available: c.available }]
  })
  const named = variantRows.find((v) => v.option1_name || v.option2_name)

  const images: GalleryImage[] = galleryRows(imagesRes.data ?? [], productKind).flatMap((r) => {
    const image = resolveRemoteImage(resolveMediaPath(r.storage_path))
    return image ? [{ image, alt: r.alt?.trim() || base.name }] : []
  })
  if (images.length === 0) {
    const cover = resolveRemoteImage(base.cover_image_url)
    if (cover) images.push({ image: cover, alt: base.name })
  }

  const pickupRow = pickupRes.data
  const pickup: PagePlace | null = pickupRow
    ? {
        id: `shop:${base.listing_id}`,
        name: base.shop.name,
        street: pickupRow.address_line_1,
        city: pickupRow.city_text,
        state: pickupRow.state,
        zip: pickupRow.zip,
        lat: pickupRow.lat,
        lng: pickupRow.lng,
      }
    : null

  return {
    kind: 'seller',
    id: base.id,
    slug: base.global_slug,
    name: base.name,
    description: base.description,
    department: isProductDepartment(base.department) ? base.department : null,
    shop: base.shop,
    productKind,
    delivery: base.shipping_options,
    images,
    variants,
    optionNames: { option1: named?.option1_name ?? null, option2: named?.option2_name ?? null },
    shipping: profileRes.data ?? null,
    returnPolicy: sellerRes.data?.return_policy ?? null,
    // The item's own note, else the shop's note from Shop Settings (2e).
    returnNote: base.return_policy_note ?? sellerRes.data?.return_note ?? null,
    formats: (filesRes.data ?? []).flatMap((f) => {
      const ext = digitalFileExt(f.filename)
      return ext ? [ext] : []
    }),
    disclosure: (disclosureRes.data ?? null) as unknown as SellerDisclosure | null,
    stockists: stocked.physical,
    pickup,
    more,
    alsoLike,
  }
}

interface SellerBase {
  id: string
  listing_id: string
  name: string
  global_slug: string
  description: string | null
  department: string | null
  cover_image_url: string | null
  product_kind: string
  shipping_options: string
  shipping_profile_id: string | null
  return_policy_note: string | null
  shop: ShopRef
}

async function loadSeller(db: Service, slug: string): Promise<SellerPage | UnavailablePage | null> {
  const { data: product, error } = await db
    .from('marketplace_products')
    .select(
      'id, listing_id, name, global_slug, description, department, cover_image_url, product_kind, shipping_options, shipping_profile_id, return_policy_note, approved_at, status, review_status, hidden_at, listings!inner(id, name, slug, status, deleted_at, cities!listings_city_id_fkey(name))'
    )
    .eq('global_slug', slug)
    .maybeSingle()
  if (error) throw new ProductLoadError('product')
  if (!product || !product.approved_at) return null

  const shop = shopRef(product.listing_id, product.listings as unknown as ListingJoin)
  const { data: open, error: viewError } = await db.from(PURCHASABLE_PRODUCTS_VIEW).select('id').eq('id', product.id).maybeSingle()
  if (viewError) throw new ProductLoadError('purchasable')

  if (!open) {
    // Shop sweep M10: "unavailable" is for an item that is sold out or a shop
    // that paused checkout. A product taken down, or a shop deleted,
    // unpublished or suspended, is not found: its name, shop and More From
    // row stay off the site.
    if (await takenDown(db, product)) return null
    const [more, { data: vacation }] = await Promise.all([
      loadMoreFromShop(db, shop, product.id),
      db.from('seller_accounts').select('vacation_mode, vacation_note').eq('listing_id', product.listing_id).maybeSingle(),
    ])
    return {
      kind: 'unavailable',
      id: product.id,
      slug: product.global_slug,
      name: product.name,
      shop,
      more,
      away: vacation?.vacation_mode ? vacationNote(vacation.vacation_note) : null,
    }
  }
  const page = await loadSellerPage(db, { ...product, shop })
  // Sold out between the view read and the stock read: the same page as any
  // sold-out item.
  if (!page.variants.some((v) => v.available !== 0)) {
    return { kind: 'unavailable', id: page.id, slug: page.slug, name: page.name, shop, more: await loadMoreFromShop(db, shop, page.id) }
  }
  return page
}

/** The product or its shop was taken off the site, not just paused. */
async function takenDown(
  db: Service,
  product: { listing_id: string; status: string; review_status: string; hidden_at: string | null; listings: unknown }
): Promise<boolean> {
  const listing = product.listings as { status?: string | null; deleted_at?: string | null } | null
  if (product.status !== 'active' || product.review_status !== 'approved' || product.hidden_at) return true
  if (!listing || listing.deleted_at || listing.status !== 'published') return true
  const [{ data: status, error: statusError }, { data: account, error: accountError }] = await Promise.all([
    db.from('seller_status').select('suspended_at').eq('listing_id', product.listing_id).maybeSingle(),
    db.from('seller_accounts').select('inform_status').eq('listing_id', product.listing_id).maybeSingle(),
  ])
  if (statusError || accountError) throw new ProductLoadError('purchasable')
  return Boolean(status?.suspended_at) || account?.inform_status === 'suspended'
}

// ─── Directory items ─────────────────────────────────────────────────────────

type BrandJoin = {
  name: string
  slug: string
  city: string | null
  state: string | null
  status: string
  claimed_by: string | null
  website_url: string | null
} | null

async function loadDirectory(db: Service, slug: string): Promise<DirectoryPage | null> {
  const { data: p, error } = await db
    .from('directory_products')
    .select(
      'id, name, global_slug, department, description, image_path, size_text, price_low_cents, price_high_cents, directory_brands!inner(name, slug, city, state, status, claimed_by, website_url)'
    )
    .eq('global_slug', slug)
    .eq('status', 'listed')
    .eq('directory_brands.status', 'listed')
    .maybeSingle()
  if (error) throw new ProductLoadError('directory product')
  if (!p) return null
  const brand = p.directory_brands as unknown as BrandJoin
  if (!brand) return null
  const department = isProductDepartment(p.department) ? p.department : null
  const [stocked, more, alsoLike] = await Promise.all([
    loadStockists(db, 'directory_product_id', p.id, true),
    loadMoreFromBrand(db, brand.slug, p.id),
    loadAlsoLike(db, department, { id: p.id, brandSlug: brand.slug }),
  ])
  return {
    kind: 'directory',
    id: p.id,
    slug: p.global_slug,
    name: p.name,
    sizeText: p.size_text,
    description: p.description,
    department,
    image: resolveRemoteImage(resolveMediaPath(p.image_path)),
    lowCents: p.price_low_cents,
    highCents: p.price_high_cents,
    brand: {
      name: brand.name,
      slug: brand.slug,
      city: brand.city,
      state: brand.state,
      claimed: !!brand.claimed_by,
      websiteUrl: brand.website_url?.startsWith('https://') ? brand.website_url : null,
    },
    stockists: stocked.physical,
    online: stocked.online,
    more,
    alsoLike,
  }
}

// ─── The page ────────────────────────────────────────────────────────────────

/** The product page for a slug, or null for a 404. Throws ProductLoadError. */
export const loadProductPage = cache(async (slug: string): Promise<ProductPageData | null> => {
  const db = createServiceClient()
  if (isShopSelling()) {
    const seller = await loadSeller(db, slug)
    if (seller) return seller
  }
  return loadDirectory(db, slug)
})
