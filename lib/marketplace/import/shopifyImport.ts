// =============================================================================
// Bringing Shopify products in as drafts (ticket 360, Shop round 2 2f)
// =============================================================================
// Two server steps. The browser drives them, so no single call runs long:
//
//   * readShopifyStore: one page of a store's public /products.json, read
//     through the guarded fetch. https only, public addresses only, redirects
//     only within the store, 10 s and 5 MB per page, 20 pages at most.
//   * importShopifyProduct: one product. Checked against the editor's limits
//     again (importedProductSchema), then created or updated as a draft with
//     its photos.
//
// Re-import matches on (listing_id, source, external_id), the 221 unique
// index. A draft is updated in place. A product that was sent for review,
// is live or is archived is never touched: "Already in Your Shop".
//
// Photos come from cdn.shopify.com only and go through storeProductImage, the
// same pipeline as an upload (type from the bytes, AI check, re-encode). A
// physical product's photos land as Styled Images: only the owner can say a
// photo shows the real item, which they do in the editor by moving it to Main
// or Real with the tick. The import marks the likely Main and Real
// (suggestSlots: alt text, the store's variant photos, plain backgrounds) so
// the editor can offer that as one step, and links variant photos to their
// variant. A fully AI-made photo is dropped there, with the reason shown.
//
// A store link that isn't the website on the owner's page doesn't stop the
// import. productSave.ts holds those products for a person at Send for Review.
// =============================================================================

import 'server-only'

import { createServiceClient } from '@/lib/supabase/server'
import { trackServerEvent } from '@/lib/analytics/server'
import { assertCanAddMarketplaceItem } from '@/lib/marketplace/entitlements'
import { uniqueGlobalSlug } from '@/lib/marketplace/globalSlug'
import { slugify } from '@/lib/marketplace/directorySchema'
import { revalidateProduct } from '@/lib/marketplace/productSave'
import { productStage } from '@/lib/marketplace/productReview'
import { storeProductImage } from '@/lib/marketplace/productImages'
import { isPlainBackground } from '@/lib/media/plainBackground'
import { provenanceRecord } from '@/lib/media/provenance'
import { AI_REJECTED_CODE, PHOTO_LIMIT_CODE } from '@/lib/marketplace/photoPolicy'
import { IMAGE_TOO_SMALL_CODE } from '@/lib/media/photoQuality'
import { SIGNATURE_MISMATCH_CODE } from '@/lib/security/file-signature'
import { safeFetch, SafeFetchError } from '@/lib/import/safe-fetch'
import { checkRateLimit } from '@/lib/security/rate-limit'
import {
  COULD_NOT_READ,
  draftFields,
  draftVariants,
  importedProductSchema,
  isShopifyCdn,
  normaliseStoreUrl,
  parseProductsJson,
  productsJsonUrl,
  redirectAllowed,
  sameStore,
  STORE_PAGE_SIZE,
  STORE_PAGES_MAX,
  type DraftVariant,
} from './shopify'
import { suggestSlots, type SuggestedSlot } from './suggestSlots'
import type { ImportedProduct } from './types'

type Service = ReturnType<typeof createServiceClient>

const STORE_MAX_BYTES = 5 * 1024 * 1024
const STORE_TIMEOUT_MS = 10_000
const IMAGE_MAX_BYTES = 10 * 1024 * 1024
const IMAGE_TIMEOUT_MS = 10_000
const READS_PER_HOUR = 60
const PRODUCTS_PER_HOUR = 600

const SLOW_DOWN = 'You have brought in a lot at once. Please wait a few minutes and try again.'
const NO_PAGE = 'We could not find that page. Reload and try again.'

/** Where each product already stands in this shop, by Shopify handle. */
export type ExistingState = 'draft' | 'in_shop'

export type StoreRead =
  | {
      ok: true
      products: ImportedProduct[]
      /** A full page came back, so there may be more. */
      more: boolean
      /** The store is the website on the owner's page. */
      matchesPage: boolean
      existing: Record<string, ExistingState>
    }
  | { ok: false; error: string }

export type ImportOneResult =
  | {
      status: 'created' | 'updated'
      productId: string
      name: string
      photos: number
      /** Why a photo didn't come over, once per reason. */
      photoNotes: string[]
      /** Some photos are marked as the likely Main and Real, waiting for the owner's tick. */
      suggested: boolean
    }
  | { status: 'skipped'; productId: string; name: string; message: string }
  | { status: 'failed'; name: string; message: string; stop?: boolean }

type Listing = { id: string; slug: string; tier: string | null }

export async function ownerListing(service: Service, userId: string, listingId: string): Promise<Listing | null> {
  const { data } = await service
    .from('listings')
    .select('id, slug, tier')
    .eq('id', listingId)
    .eq('owner_user_id', userId)
    .is('deleted_at', null)
    .maybeSingle()
  return data ?? null
}

async function pageWebsite(service: Service, listingId: string): Promise<string | null> {
  const { data } = await service.from('listing_details_business').select('website_url').eq('listing_id', listingId).maybeSingle()
  return data?.website_url ?? null
}

type ExistingRow = { id: string; external_id: string | null; status: string; review_status: string; global_slug: string; department: string | null }

async function existingRows(service: Service, listingId: string, handles: readonly string[]): Promise<ExistingRow[]> {
  if (handles.length === 0) return []
  const { data } = await service
    .from('marketplace_products')
    .select('id, external_id, status, review_status, global_slug, department')
    .eq('listing_id', listingId)
    .eq('source', 'shopify')
    .in('external_id', [...handles])
  return data ?? []
}

const stateOf = (row: ExistingRow): ExistingState => (productStage(row.status, row.review_status) === 'draft' ? 'draft' : 'in_shop')

/** Which of these handles are already in the shop. Used after a CSV is read in the browser. */
export async function existingImports(
  userId: string,
  listingId: string,
  handles: readonly string[]
): Promise<Record<string, ExistingState> | null> {
  const service = createServiceClient()
  if (!(await ownerListing(service, userId, listingId))) return null
  const out: Record<string, ExistingState> = {}
  for (let i = 0; i < handles.length; i += 200) {
    for (const row of await existingRows(service, listingId, handles.slice(i, i + 200))) {
      if (row.external_id) out[row.external_id] = stateOf(row)
    }
  }
  return out
}

/** One page of the store's catalog. */
export async function readShopifyStore(userId: string, listingId: string, link: string, page: number): Promise<StoreRead> {
  const store = normaliseStoreUrl(link)
  if (!store.ok) return { ok: false, error: store.error }
  if (!Number.isInteger(page) || page < 1 || page > STORE_PAGES_MAX) return { ok: false, error: COULD_NOT_READ }

  const service = createServiceClient()
  if (!(await ownerListing(service, userId, listingId))) return { ok: false, error: NO_PAGE }
  if (!(await checkRateLimit({ bucket: 'shopify_import', identifier: `read:${userId}`, limit: READS_PER_HOUR, windowSeconds: 3600 }))) {
    return { ok: false, error: SLOW_DOWN }
  }

  let finalHost = store.host
  let body: unknown
  try {
    const res = await safeFetch(productsJsonUrl(store.origin, page), {
      maxBytes: STORE_MAX_BYTES,
      timeoutMs: STORE_TIMEOUT_MS,
      maxRedirects: 3,
      accept: 'application/json',
      allowRedirect: (from, to) => to.protocol === 'https:' && redirectAllowed(from.hostname, to.hostname, store.host),
    })
    if (res.status !== 200 || !res.contentType.includes('json')) return { ok: false, error: COULD_NOT_READ }
    finalHost = new URL(res.url).hostname
    body = JSON.parse(res.body.toString('utf8'))
  } catch (err) {
    if (err instanceof SafeFetchError && err.code === 'not_found') {
      return { ok: false, error: 'We could not find that store. Check the address and try again.' }
    }
    return { ok: false, error: COULD_NOT_READ }
  }

  const website = await pageWebsite(service, listingId)
  const matchesPage = sameStore([store.host, finalHost], website)
  // The product link names the address that matched the page, so the check
  // at Send for Review sees the same answer.
  const linkHost = matchesPage && sameStore([store.host], website) ? store.host : finalHost
  const products = parseProductsJson(body, `https://${linkHost}`)
  if (!products) return { ok: false, error: COULD_NOT_READ }

  const raw = (body as { products: unknown[] }).products
  const existing: Record<string, ExistingState> = {}
  for (const row of await existingRows(service, listingId, products.map((p) => p.externalId))) {
    if (row.external_id) existing[row.external_id] = stateOf(row)
  }
  return {
    ok: true,
    products,
    more: raw.length >= STORE_PAGE_SIZE && page < STORE_PAGES_MAX,
    matchesPage,
    existing,
  }
}

// ---------------------------------------------------------------------------
// One product
// ---------------------------------------------------------------------------

const PHOTO_NOTES: Record<string, string> = {
  [AI_REJECTED_CODE]: 'A fully AI-made photo was left out.',
  [IMAGE_TOO_SMALL_CODE]: 'A photo was too small to use.',
  INVALID_IMAGE: 'A photo could not be read.',
  [SIGNATURE_MISMATCH_CODE]: 'A photo could not be read.',
  [PHOTO_LIMIT_CODE]: 'Some photos were over the limit.',
}

async function download(src: string): Promise<Buffer | null> {
  if (!isShopifyCdn(src)) return null
  try {
    const res = await safeFetch(src, {
      maxBytes: IMAGE_MAX_BYTES,
      timeoutMs: IMAGE_TIMEOUT_MS,
      maxRedirects: 2,
      accept: 'image/jpeg,image/png,image/webp;q=0.9,*/*;q=0.1',
      allowRedirect: (_from, to) => isShopifyCdn(to.toString()),
    })
    return res.status === 200 ? res.body : null
  } catch {
    return null
  }
}

type PhotosAdded = { added: number; notes: string[]; suggested: boolean }

async function addPhotos(service: Service, userId: string, productId: string, p: ImportedProduct): Promise<PhotosAdded> {
  const notes = new Set<string>()
  // Downloads run together; storing stays in order so positions follow the store.
  const files = await Promise.all(p.images.map((img) => download(img.src)))
  const physical = p.kind === 'physical'

  // Physical: every photo is Styled, and the ones that look like the real item
  // are marked for the owner's tick in the editor (suggestSlots).
  const suggestions: Array<SuggestedSlot | null> = p.images.map(() => null)
  let variantIdOf = new Map<string, string>()
  if (physical && files.some(Boolean)) {
    const { data: variants } = await service.from('product_variants').select('id, external_id').eq('product_id', productId)
    variantIdOf = new Map((variants ?? []).filter((v) => v.external_id).map((v) => [v.external_id!, v.id]))
    const kept = p.images.flatMap((img, i) => (files[i] ? [i] : []))
    const candidates = await Promise.all(
      kept.map(async (i) => ({
        alt: p.images[i]!.alt,
        linked: p.images[i]!.variantIds.some((id) => variantIdOf.has(id)),
        plain: await isPlainBackground(files[i]!),
        ai: provenanceRecord(new Uint8Array(files[i]!)).kind !== null,
      }))
    )
    suggestSlots(candidates).forEach((slot, n) => (suggestions[kept[n]!] = slot))
  }

  let added = 0
  let suggested = false
  for (let i = 0; i < p.images.length; i++) {
    const original = files[i]
    if (!original) {
      notes.add('A photo could not be downloaded.')
      continue
    }
    const image = p.images[i]!
    const slot = physical ? 'styled' : added === 0 ? 'main' : 'real'
    const variantId = physical ? (image.variantIds.map((id) => variantIdOf.get(id)).find(Boolean) ?? null) : null
    const stored = await storeProductImage({
      userId,
      productId,
      slot,
      confirmed: false,
      aiHint: null,
      hold: false,
      variantId,
      alt: image.alt,
      original,
      sourceUrl: image.src,
      suggestedSlot: suggestions[i],
    })
    if (stored.ok) {
      added++
      if (suggestions[i]) suggested = true
    } else notes.add(PHOTO_NOTES[stored.code] ?? 'A photo could not be saved.')
  }
  return { added, notes: [...notes], suggested }
}

const failed = (name: string, message: string, stop = false): ImportOneResult => ({ status: 'failed', name, message, ...(stop ? { stop } : {}) })

/** Creates or updates one draft. */
export async function importShopifyProduct(userId: string, listingId: string, input: unknown): Promise<ImportOneResult> {
  const parsed = importedProductSchema.safeParse(input)
  const label = typeof (input as { name?: unknown })?.name === 'string' ? String((input as { name: string }).name).slice(0, 200) : 'This product'
  if (!parsed.success) return failed(label, 'We could not read this product.')
  const p = parsed.data as ImportedProduct

  const service = createServiceClient()
  const listing = await ownerListing(service, userId, listingId)
  if (!listing) return failed(p.name, NO_PAGE, true)
  if (!(await checkRateLimit({ bucket: 'shopify_import', identifier: `item:${userId}`, limit: PRODUCTS_PER_HOUR, windowSeconds: 3600 }))) {
    return failed(p.name, SLOW_DOWN, true)
  }

  const fields = draftFields(p)
  const variants = draftVariants(p)
  const now = new Date().toISOString()
  const [existing] = await existingRows(service, listing.id, [p.externalId])

  if (existing) {
    if (stateOf(existing) !== 'draft') {
      return { status: 'skipped', productId: existing.id, name: p.name, message: 'Already in Your Shop' }
    }
    const { error } = await service
      .from('marketplace_products')
      .update({
        name: fields.name,
        description: fields.description,
        tags: fields.tags,
        product_kind: fields.product_kind,
        shipping_options: fields.shipping_options,
        price_cents: fields.price_cents,
        compare_at_price_cents: fields.compare_at_price_cents,
        // The owner's own pick stays.
        ...(existing.department ? {} : { department: fields.department, product_type: fields.product_type }),
        external_handle: p.handle,
        source_url: p.sourceUrl,
        imported_at: now,
      })
      .eq('id', existing.id)
      .eq('status', 'draft')
    if (error) return failed(p.name, 'This product could not be updated. Please try again.')
    const synced = await syncVariants(service, existing.id, variants)
    if (!synced) return failed(p.name, 'This product could not be updated. Please try again.')

    const { count } = await service
      .from('product_images')
      .select('id', { count: 'exact', head: true })
      .eq('product_id', existing.id)
      .neq('review_status', 'removed')
    const photos: PhotosAdded = (count ?? 0) === 0 ? await addPhotos(service, userId, existing.id, p) : { added: 0, notes: [], suggested: false }
    revalidateProduct(existing.id, existing.global_slug)
    return { status: 'updated', productId: existing.id, name: p.name, photos: photos.added, photoNotes: photos.notes, suggested: photos.suggested }
  }

  const refusal = await assertCanAddMarketplaceItem(listing.id, listing.tier, 'product')
  if (refusal) return failed(p.name, refusal.error, true)

  const base = (slugify(p.handle) || slugify(p.name) || `product-${Date.now().toString(36)}`).slice(0, 80)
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
      ...fields,
      listing_id: listing.id,
      slug,
      global_slug: globalSlug,
      status: 'draft',
      created_by: userId,
      source: 'shopify',
      external_id: p.externalId,
      external_handle: p.handle,
      source_url: p.sourceUrl,
      imported_at: now,
    })
    .select('id')
    .single()
  if (error || !created) {
    // Two imports of the same product at once: the unique index keeps one.
    if (error?.code === '23505') {
      const [again] = await existingRows(service, listing.id, [p.externalId])
      if (again) return { status: 'skipped', productId: again.id, name: p.name, message: 'Already in Your Shop' }
    }
    return failed(p.name, 'This product could not be brought in. Please try again.')
  }

  const { error: variantError } = await service
    .from('product_variants')
    .insert(variants.map((v) => ({ ...v, product_id: created.id })))
  if (variantError) {
    await service.from('marketplace_products').delete().eq('id', created.id)
    return failed(p.name, 'This product could not be brought in. Please try again.')
  }

  const photos = await addPhotos(service, userId, created.id, p)

  trackServerEvent({
    event_name: 'product_created',
    entity_id: created.id,
    entity_type: 'marketplace_product',
    user_id: userId,
    properties: { listing_id: listing.id, product_kind: p.kind, source: 'shopify' },
  })
  revalidateProduct(created.id, globalSlug)
  return { status: 'created', productId: created.id, name: p.name, photos: photos.added, photoNotes: photos.notes, suggested: photos.suggested }
}

/**
 * A draft's variants after a re-import: matched on the store's id, prices,
 * SKUs and choices refreshed. Stock the owner already set stays unless the
 * file brought a count. Variants the store no longer has are removed.
 */
async function syncVariants(service: Service, productId: string, next: DraftVariant[]): Promise<boolean> {
  const { data: current, error } = await service
    .from('product_variants')
    .select('id, external_id, stock_mode, quantity')
    .eq('product_id', productId)
  if (error) return false
  const byExternal = new Map((current ?? []).filter((v) => v.external_id).map((v) => [v.external_id!, v]))
  const kept = new Set<string>()
  for (const v of next) {
    const match = byExternal.get(v.external_id)
    if (match) {
      kept.add(match.id)
      const ownerStock = match.stock_mode === 'unlimited' || match.quantity > 0
      const { error: e } = await service
        .from('product_variants')
        .update({
          option1_name: v.option1_name,
          option1_value: v.option1_value,
          option2_name: v.option2_name,
          option2_value: v.option2_value,
          price_cents: v.price_cents,
          sku: v.sku,
          position: v.position,
          is_active: true,
          ...(ownerStock && v.quantity === 0 ? {} : { stock_mode: v.stock_mode, quantity: v.quantity }),
        })
        .eq('id', match.id)
      if (e) return false
    }
  }
  const gone = (current ?? []).filter((v) => !kept.has(v.id)).map((v) => v.id)
  if (gone.length) {
    const { error: e } = await service.from('product_variants').delete().in('id', gone)
    if (e) return false
  }
  const fresh = next.filter((v) => !byExternal.has(v.external_id))
  if (fresh.length) {
    const { error: e } = await service.from('product_variants').insert(fresh.map((v) => ({ ...v, product_id: productId })))
    if (e) return false
  }
  return true
}
