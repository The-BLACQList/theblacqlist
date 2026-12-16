// =============================================================================
// Products list actions (Shop round 2, 2b): Duplicate, Quick Edit and bulk
// =============================================================================
// Each one checks the signed-in user owns every product it touches, then
// writes with the service role, as productSave.ts does.
//
//   * Duplicate copies the product and its sizes as a new draft. Photos and
//     files are not copied: deleting a photo removes its stored file, so two
//     products can't share one, and each item needs its own real photo tick.
//     The restricted-item tick is not copied either.
//   * Quick Edit sets the price and stock of a product with one size.
//   * Bulk Archive, Restore and Set Stock. Restore brings a product back as a
//     draft, so it goes through Send for Review again.
// =============================================================================

import 'server-only'

import { createClient, createServiceClient } from '@/lib/supabase/server'
import { trackServerEvent } from '@/lib/analytics/server'
import { assertCanAddMarketplaceItem, marketplaceAllowances } from '@/lib/marketplace/entitlements'
import { uniqueGlobalSlug } from '@/lib/marketplace/globalSlug'
import { slugify } from '@/lib/marketplace/directorySchema'
import { revalidateProduct } from '@/lib/marketplace/productSave'
import {
  BULK_MAX,
  copyName,
  parseQuickEdit,
  parseStock,
  quickEditVariant,
  stockError,
  type ListVariant,
  type QuickEditInput,
} from '@/lib/marketplace/productsList'

type Service = ReturnType<typeof createServiceClient>
export type ListActionResult = { success: true; message: string; productId?: string } | { error: string }

const NOT_FOUND = 'Product not found. Reload the page and try again.'

async function signedInUserId(): Promise<string | null> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return user?.id ?? null
}

type Owned = { id: string; listing_id: string; global_slug: string; status: string }

/** The products in ids the user owns, or null when any of them isn't theirs. */
async function ownedProducts(service: Service, userId: string, ids: readonly string[]): Promise<Owned[] | null> {
  const unique = [...new Set(ids)]
  if (unique.length === 0 || unique.length > BULK_MAX) return null
  const { data } = await service
    .from('marketplace_products')
    .select('id, listing_id, global_slug, status, listings!inner(owner_user_id, deleted_at)')
    .in('id', unique)
  const rows = (data ?? []).filter((r) => {
    const l = (Array.isArray(r.listings) ? r.listings[0] : r.listings) as
      | { owner_user_id: string | null; deleted_at: string | null }
      | undefined
    return l?.owner_user_id === userId && !l.deleted_at
  })
  if (rows.length !== unique.length) return null
  return rows.map(({ id, listing_id, global_slug, status }) => ({ id, listing_id, global_slug, status }))
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export async function duplicateProduct(productId: string): Promise<ListActionResult> {
  const userId = await signedInUserId()
  if (!userId) return { error: 'You must be signed in.' }
  const service = createServiceClient()
  const owned = await ownedProducts(service, userId, [productId])
  if (!owned) return { error: NOT_FOUND }

  const [{ data: source }, { data: listing }, { data: variants }] = await Promise.all([
    service
      .from('marketplace_products')
      .select(
        `name, description, department, product_type, tags, product_kind, price_cents, shipping_options,
         compare_at_price_cents, shipping_profile_id, return_policy_days, return_policy_note,
         restricted_category, made_with_ai`
      )
      .eq('id', productId)
      .single(),
    service.from('listings').select('id, slug, tier').eq('id', owned[0]!.listing_id).single(),
    service
      .from('product_variants')
      .select(
        'option1_name, option1_value, option2_name, option2_value, price_cents, stock_mode, quantity, low_stock_threshold, position, is_active, looks_different'
      )
      .eq('product_id', productId)
      .order('position', { ascending: true }),
  ])
  if (!source || !listing) return { error: NOT_FOUND }

  const refusal = await assertCanAddMarketplaceItem(listing.id, listing.tier, 'product')
  if (refusal) return { error: refusal.error }

  const name = copyName(source.name)
  const base = (slugify(name) || `product-${Date.now().toString(36)}`).slice(0, 80)
  const { data: clash } = await service
    .from('marketplace_products')
    .select('id')
    .eq('listing_id', listing.id)
    .eq('slug', base)
    .maybeSingle()
  const slug = clash ? `${base}-${Date.now().toString(36)}` : base
  const globalSlug = await uniqueGlobalSlug(service, `${listing.slug}-${slug}`)

  const { data: created, error } = await service
    .from('marketplace_products')
    .insert({
      ...source,
      name,
      listing_id: listing.id,
      slug,
      global_slug: globalSlug,
      status: 'draft',
      restricted_attested_at: null,
      created_by: userId,
    })
    .select('id')
    .single()
  if (error || !created) return { error: 'The copy could not be made. Please try again.' }

  if ((variants ?? []).length) {
    const { error: variantError } = await service
      .from('product_variants')
      .insert((variants ?? []).map((v) => ({ ...v, product_id: created.id })))
    if (variantError) {
      await service.from('marketplace_products').delete().eq('id', created.id)
      return { error: 'The copy could not be made. Please try again.' }
    }
  }

  trackServerEvent({
    event_name: 'product_created',
    entity_id: created.id,
    entity_type: 'marketplace_product',
    user_id: userId,
    properties: { listing_id: listing.id, product_kind: source.product_kind, duplicated_from: productId },
  })
  revalidateProduct(created.id, globalSlug)
  return { success: true, productId: created.id, message: 'Copy Saved as a Draft. Add photos, then send it for review.' }
}

export async function quickEditProduct(productId: string, input: QuickEditInput): Promise<ListActionResult> {
  const userId = await signedInUserId()
  if (!userId) return { error: 'You must be signed in.' }
  const service = createServiceClient()
  const owned = await ownedProducts(service, userId, [productId])
  if (!owned) return { error: NOT_FOUND }

  const [{ data: product }, { data: variants }] = await Promise.all([
    service.from('marketplace_products').select('compare_at_price_cents').eq('id', productId).single(),
    service
      .from('product_variants')
      .select('id, price_cents, option1_value, option2_value, sku, stock_mode, quantity, low_stock_threshold, is_active')
      .eq('product_id', productId),
  ])
  const variant = quickEditVariant((variants ?? []) as ListVariant[])
  if (!product || !variant) return { error: 'This product has sizes or options. Open Edit to change it.' }

  const parsed = parseQuickEdit({
    price: input.price,
    quantity: variant.stock_mode === 'unlimited' ? null : input.quantity,
  })
  if (!parsed.ok) return { error: parsed.error }
  if (product.compare_at_price_cents !== null && product.compare_at_price_cents <= parsed.priceCents) {
    return { error: 'The price must stay below the compare-at price. Open Edit to change both.' }
  }

  const { error: variantError } = await service
    .from('product_variants')
    .update({ price_cents: parsed.priceCents, ...(parsed.quantity === null ? {} : { quantity: parsed.quantity }) })
    .eq('id', variant.id)
    .eq('product_id', productId)
  if (variantError) return { error: 'The change could not be saved. Please try again.' }
  // Older readers still look at the product's own price.
  await service.from('marketplace_products').update({ price_cents: parsed.priceCents }).eq('id', productId)

  revalidateProduct(productId, owned[0]!.global_slug)
  return { success: true, message: 'Saved.' }
}

export type BulkOp = { op: 'archive' } | { op: 'restore' } | { op: 'stock'; quantity: string }

export async function bulkProducts(ids: readonly string[], action: BulkOp): Promise<ListActionResult> {
  const userId = await signedInUserId()
  if (!userId) return { error: 'You must be signed in.' }
  if (ids.length > BULK_MAX) return { error: `Choose up to ${BULK_MAX} products at a time.` }
  const service = createServiceClient()
  const owned = await ownedProducts(service, userId, ids)
  if (!owned) return { error: NOT_FOUND }
  const allIds = owned.map((p) => p.id)

  let message: string
  if (action.op === 'archive') {
    const targets = owned.filter((p) => p.status !== 'archived').map((p) => p.id)
    if (targets.length) {
      const { error } = await service.from('marketplace_products').update({ status: 'archived' }).in('id', targets)
      if (error) return { error: 'The products could not be archived. Please try again.' }
    }
    message = `${plural(targets.length, 'Product', 'Products')} Archived. Nothing was deleted, and Restore brings them back.`
  } else if (action.op === 'restore') {
    // An archived product frees its plan slot, so a restore takes one back.
    const archived = owned.filter((p) => p.status === 'archived')
    const listingIds = [...new Set(archived.map((p) => p.listing_id))]
    const { data: listings } = listingIds.length
      ? await service.from('listings').select('id, tier').in('id', listingIds)
      : { data: [] as { id: string; tier: string | null }[] }
    const allowances = await marketplaceAllowances(listings ?? [])
    const room = new Map(
      allowances.map((a) => [
        a.listingId,
        !a.tierIncludesStorefront ? 0 : a.limit === null ? Number.POSITIVE_INFINITY : Math.max(0, a.limit - a.used),
      ])
    )
    const targets: string[] = []
    for (const p of archived) {
      const left = room.get(p.listing_id) ?? 0
      if (left <= 0) continue
      targets.push(p.id)
      room.set(p.listing_id, left - 1)
    }
    if (targets.length) {
      const { error } = await service.from('marketplace_products').update({ status: 'draft' }).in('id', targets)
      if (error) return { error: 'The products could not be restored. Please try again.' }
    }
    const left = archived.length - targets.length
    message = `${plural(targets.length, 'Product', 'Products')} Restored as Drafts. Send each one for review when it is ready.`
    if (left > 0) message += ` ${plural(left, 'product stays', 'products stay')} archived because your plan is full.`
  } else {
    const quantity = parseStock(action.quantity)
    if (quantity === null) return { error: stockError() }
    const { data: updated, error } = await service
      .from('product_variants')
      .update({ quantity })
      .in('product_id', allIds)
      .eq('stock_mode', 'tracked')
      .select('product_id')
    if (error) return { error: 'The stock could not be saved. Please try again.' }
    const touched = new Set((updated ?? []).map((v) => v.product_id)).size
    message = `Stock Set to ${quantity} on ${plural(touched, 'Product', 'Products')}. Unlimited stock stays as it was.`
  }

  for (const p of owned) revalidateProduct(p.id, p.global_slug)
  return { success: true, message }
}
