import 'server-only'

import { escapeLikePattern } from '@/lib/db/like'
import { resolveMediaPath } from '@/lib/listings/coverImage'
import { createServiceClient } from '@/lib/supabase/server'

import { isProductDepartment } from './departments'
import { isShopSelling, PURCHASABLE_PRODUCTS_VIEW, type PurchasableNonNull } from './purchasable'
import { searchWords } from './productSearchWords'
import { sellerItem, type ShopItem } from './shopItem'

// Track 3: product search for the Shop bar, All Products and /search. Seller
// items come from the purchasable view (ticket 221), so nothing sold out or
// unsellable shows, and none until the cart is on. Directory items follow, as
// on Shop Home. Each word has to be in the item's name. Newest first. A city
// (Makers by City on Shop Home) keeps items whose maker is in that city.

export const ALL_PRODUCTS_LIMIT = 48

export class ProductSearchError extends Error {
  constructor(part: string) {
    super(`productSearch: ${part} read failed`)
    this.name = 'ProductSearchError'
  }
}

type ListingRef = { name: string; cities: { name: string } | null } | null
type BrandRef = { name: string; city: string | null } | null

/**
 * Seller items, then directory items, for a search or (with no words) the
 * newest of everything. Throws ProductSearchError when a read fails.
 */
export async function loadShopProducts({
  q,
  city,
  limit = ALL_PRODUCTS_LIMIT,
}: {
  q?: string | null
  city?: string | null
  limit?: number
}): Promise<ShopItem[]> {
  const words = searchWords(q)
  // Case-insensitive equality: ilike with the wildcards escaped.
  const cityPattern = city ? escapeLikePattern(city) : null
  const db = createServiceClient()

  const sellerRead = async (): Promise<ShopItem[]> => {
    if (!isShopSelling()) return []
    let query = db
      .from(PURCHASABLE_PRODUCTS_VIEW)
      .select(
        `id, name, global_slug, department, cover_image_url, min_price_cents, compare_at_price_cents, shipping_options, product_kind, created_at, listing_id, listings!inner(name, cities!listings_city_id_fkey${cityPattern ? '!inner' : ''}(name))`
      )
    if (cityPattern) query = query.ilike('listings.cities.name', cityPattern)
    for (const w of words) query = query.ilike('name', `%${escapeLikePattern(w)}%`)
    const { data, error } = await query
      .order('created_at', { ascending: false })
      .limit(limit)
      .overrideTypes<Array<PurchasableNonNull>>()
    if (error) throw new ProductSearchError('seller items')
    return (data ?? []).map((r) => {
      const l = r.listings as unknown as ListingRef
      return sellerItem(r, { name: l?.name ?? '', city: l?.cities?.name ?? null })
    })
  }

  const directoryRead = async (): Promise<ShopItem[]> => {
    let query = db
      .from('directory_products')
      .select(
        'id, name, global_slug, department, image_path, price_low_cents, price_high_cents, created_at, directory_brands!inner(name, city, status)'
      )
      .eq('status', 'listed')
      .eq('directory_brands.status', 'listed')
    if (cityPattern) query = query.ilike('directory_brands.city', cityPattern)
    for (const w of words) query = query.ilike('name', `%${escapeLikePattern(w)}%`)
    const { data, error } = await query.order('created_at', { ascending: false }).limit(limit)
    if (error) throw new ProductSearchError('directory items')
    return (data ?? []).map((r) => {
      const brand = r.directory_brands as unknown as BrandRef
      return {
        kind: 'directory',
        id: r.id,
        slug: r.global_slug,
        name: r.name,
        department: isProductDepartment(r.department) ? r.department : null,
        imageUrl: resolveMediaPath(r.image_path),
        brand: brand?.name ?? '',
        city: brand?.city ?? null,
        how: { kind: 'stores', lowCents: r.price_low_cents, highCents: r.price_high_cents },
        createdAt: r.created_at,
      }
    })
  }

  const [seller, directory] = await Promise.all([sellerRead(), directoryRead()])
  return [...seller, ...directory].slice(0, limit)
}
