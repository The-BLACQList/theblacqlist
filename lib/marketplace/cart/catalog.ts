import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'

import type { Database } from '@/lib/supabase/types'
import { PURCHASABLE_PRODUCTS_VIEW } from '@/lib/marketplace/purchasable'
import { RETURN_POLICY_LABELS, type ReturnPolicy } from '@/lib/marketplace/sellerSetup'
import { resolveRemoteImage } from '@/lib/listings/coverImage'

import { lineCap, unsellableReason } from './build'
import type { CartCatalog, CatalogShop, CatalogVariant } from './types'

// Ticket 225. What the cart needs to know about its variants, read with the
// service role: stock and open reservations are not public, and a line for
// a product that has left the view must still be named in the notice.
// Nothing here goes to the browser except through CartView.

type Service = SupabaseClient<Database>

function optionsLabel(v: {
  option1_name: string | null
  option1_value: string | null
  option2_name: string | null
  option2_value: string | null
}): string | null {
  const parts = [
    [v.option1_name, v.option1_value],
    [v.option2_name, v.option2_value],
  ]
    .filter(([, value]) => value)
    .map(([name, value]) => (name ? `${name}: ${value}` : (value as string)))
  return parts.length ? parts.join(', ') : null
}

function must<T>(res: { data: T | null; error: unknown }, what: string): T {
  if (res.error) throw new Error(`cart catalog: ${what} read failed`)
  return (res.data ?? []) as T
}

// Shop sweep M12: an .in() list goes in the URL. Cue reads the catalog for
// hundreds of variants at once, and past a few hundred uuids the request is
// too long for the API. Each list is read in chunks of IN_CHUNK.
export const IN_CHUNK = 150

async function readIn<T>(
  ids: readonly string[],
  what: string,
  read: (chunk: string[]) => PromiseLike<{ data: T[] | null; error: unknown }>
): Promise<T[]> {
  const chunks: string[][] = []
  for (let i = 0; i < ids.length; i += IN_CHUNK) chunks.push(ids.slice(i, i + IN_CHUNK))
  const parts = await Promise.all(chunks.map(async (chunk) => must(await read(chunk), what)))
  return parts.flat()
}

export async function loadCartCatalog(service: Service, variantIds: string[]): Promise<CartCatalog> {
  const ids = [...new Set(variantIds)]
  const empty: CartCatalog = { variants: new Map(), shops: new Map(), profiles: new Map() }
  if (ids.length === 0) return empty

  const variants = await readIn(ids, 'variants', (chunk) =>
    service
      .from('product_variants')
      .select('id, product_id, option1_name, option1_value, option2_name, option2_value, price_cents, stock_mode, quantity, is_active')
      .in('id', chunk)
  )
  if (variants.length === 0) return empty

  const productIds = [...new Set(variants.map((v) => v.product_id))]
  const [products, purchasable, reservations] = await Promise.all([
    readIn(productIds, 'products', (chunk) =>
      service
        .from('marketplace_products')
        .select('id, listing_id, name, global_slug, cover_image_url, product_kind, shipping_profile_id')
        .in('id', chunk)
    ),
    readIn(productIds, 'purchasable', (chunk) => service.from(PURCHASABLE_PRODUCTS_VIEW).select('id').in('id', chunk)),
    readIn(ids, 'reservations', (chunk) =>
      service
        .from('stock_reservations')
        .select('variant_id, quantity')
        .in('variant_id', chunk)
        .is('committed_at', null)
        .is('released_at', null)
        .gt('expires_at', new Date().toISOString())
    ),
  ])

  const listingIds = [...new Set(products.map((p) => p.listing_id))]
  const profileIds = [...new Set(products.map((p) => p.shipping_profile_id).filter((id): id is string => !!id))]
  const [listings, sellers, profiles] = await Promise.all([
    readIn(listingIds, 'listings', (chunk) =>
      service.from('listings').select('id, name, slug, cities(name, states(code))').in('id', chunk)
    ),
    readIn(listingIds, 'sellers', (chunk) =>
      service.from('seller_accounts').select('listing_id, return_policy').in('listing_id', chunk)
    ),
    readIn(profileIds, 'shipping profiles', (chunk) =>
      service
        .from('shipping_profiles')
        .select('id, base_cents, additional_item_cents, free_over_cents, processing_days_min, processing_days_max')
        .in('id', chunk)
    ),
  ])

  const sellable = new Set((purchasable as { id: string | null }[]).map((p) => p.id))
  const held = new Map<string, number>()
  for (const r of reservations) held.set(r.variant_id, (held.get(r.variant_id) ?? 0) + r.quantity)
  const productById = new Map(products.map((p) => [p.id, p]))

  const variantMap = new Map<string, CatalogVariant>()
  for (const v of variants) {
    const p = productById.get(v.product_id)
    if (!p) continue
    variantMap.set(v.id, {
      variantId: v.id,
      productId: p.id,
      listingId: p.listing_id,
      productName: p.name,
      productSlug: p.global_slug,
      optionsLabel: optionsLabel(v),
      itemName: [p.name, v.option1_value, v.option2_value].filter(Boolean).join(', '),
      priceCents: v.price_cents,
      image: resolveRemoteImage(p.cover_image_url),
      productKind: p.product_kind === 'digital' ? 'digital' : 'physical',
      shippingProfileId: p.shipping_profile_id,
      available: v.stock_mode === 'unlimited' ? null : Math.max(0, v.quantity - (held.get(v.id) ?? 0)),
      isActive: v.is_active,
      productPurchasable: sellable.has(p.id),
    })
  }

  const policyByListing = new Map(sellers.map((s) => [s.listing_id, s.return_policy as ReturnPolicy | null]))
  const shopMap = new Map<string, CatalogShop>()
  for (const l of listings) {
    const city = l.cities as { name: string; states: { code: string } | null } | null
    const policy = policyByListing.get(l.id)
    shopMap.set(l.id, {
      listingId: l.id,
      name: l.name,
      slug: l.slug,
      place: city ? (city.states?.code ? `${city.name}, ${city.states.code}` : city.name) : null,
      returnsLabel: policy ? RETURN_POLICY_LABELS[policy] : null,
    })
  }

  return {
    variants: variantMap,
    shops: shopMap,
    profiles: new Map(profiles.map((p) => [p.id, p])),
  }
}

/**
 * The product page's Add to Cart choices: active, priced variants that can
 * be bought now, in the owner's order, each with its stock cap.
 */
export async function loadAddToCartOptions(
  service: Service,
  productId: string
): Promise<{ variantId: string; label: string | null; priceCents: number; max: number }[]> {
  const { data } = await service
    .from('product_variants')
    .select('id')
    .eq('product_id', productId)
    .eq('is_active', true)
    .order('position', { ascending: true })
  const ids = (data ?? []).map((v) => v.id)
  const catalog = await loadCartCatalog(service, ids)
  return ids.flatMap((id) => {
    const v = catalog.variants.get(id)
    if (!v || unsellableReason(v) || v.priceCents === null) return []
    return [{ variantId: v.variantId, label: v.optionsLabel, priceCents: v.priceCents, max: lineCap(v) }]
  })
}
