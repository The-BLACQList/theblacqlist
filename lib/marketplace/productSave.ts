// =============================================================================
// Saving a Shop product from the editor (ticket 222)
// =============================================================================
// createProductAction and updateProductAction are thin wrappers around this,
// so both read the same schema and write the same way.
//
//   * Save Draft keeps the product hidden.
//   * Send for Review checks the photos (or the file, for digital), the
//     shipping profile and the restricted-item confirmation, then sets it
//     active. reviewOnSend decides whether a person looks first.
//   * A new product is always saved as a draft: photos and files attach to a
//     product that exists, so the seller adds them on the edit page.
//
// The product row, its variants and the review fields are written with the
// service role after the ownership check. Owners can still write their product
// row directly under RLS, but the guard trigger keeps review_status out of
// their reach.
// =============================================================================

import { revalidatePath } from 'next/cache'

import { createClient, createServiceClient } from '@/lib/supabase/server'
import { SHOP_CLOSED_MESSAGE } from '@/lib/constants/marketplace'
import { sellingOpen } from '@/lib/marketplace/sellerAccess'
import { trackServerEvent } from '@/lib/analytics/server'
import { assertCanAddMarketplaceItem } from '@/lib/marketplace/entitlements'
import { uniqueGlobalSlug } from '@/lib/marketplace/globalSlug'
import { slugify } from '@/lib/marketplace/directorySchema'
import { photoGateProblems, type GatePhoto } from '@/lib/marketplace/photoPolicy'
import { queueProductReview } from '@/lib/marketplace/productImages'
import { insertShippingProfile } from '@/lib/marketplace/shippingProfileInsert'
import { reviewOnSend, type ReviewStatus, type SellerTrust } from '@/lib/marketplace/productReview'
import {
  formDataObject,
  parseTags,
  productFieldErrors,
  productSaveSchema,
  variantLabel,
  type ProductSaveInput,
} from '@/lib/marketplace/productSchema'
import { restrictedCategoryFor, restrictedWordFlags } from '@/lib/marketplace/restricted'
import { importStockProblem, importStoreMismatch } from '@/lib/marketplace/import/shopify'

type Service = ReturnType<typeof createServiceClient>

export type ProductActionState =
  | {
      success: true
      productId: string
      globalSlug: string
      status: string
      reviewStatus: string
      /** Saved, but not sent: what still stands in the way. */
      problems?: string[]
    }
  | { error: string; fieldErrors?: Partial<Record<string, string>>; problems?: string[] }
  | null

const FIX_BELOW = 'Please fix the errors below.'

export async function saveProduct(
  formData: FormData,
  mode: 'create' | 'update',
  random: () => number = Math.random
): Promise<ProductActionState> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'You must be signed in to save a product.' }
  // The editor needs the cart: variants, stock and checkout come with it.
  if (!sellingOpen()) return { error: SHOP_CLOSED_MESSAGE }

  const parsed = productSaveSchema.safeParse(formDataObject(formData))
  if (!parsed.success) return { error: FIX_BELOW, fieldErrors: productFieldErrors(parsed.error) }
  const input = parsed.data
  if (mode === 'update' && !input.product_id) return { error: 'Product not found.' }
  if (mode === 'create' && input.product_id) return { error: 'Product not found.' }

  const { data: listing } = await supabase
    .from('listings')
    .select('id, slug, tier')
    .eq('id', input.listing_id)
    .eq('owner_user_id', user.id)
    .is('deleted_at', null)
    .maybeSingle()
  if (!listing) return { error: 'Listing not found or you do not have permission.', fieldErrors: { listing_id: 'Invalid listing.' } }

  const service = createServiceClient()

  // The product as it stands, for an update. It can't move to another page.
  let current: {
    id: string
    global_slug: string
    status: string
    review_status: string
    restricted_category: string | null
    restricted_attested_at: string | null
    department: string | null
    product_type: string | null
    name: string | null
    description: string | null
    source: string
    source_url: string | null
  } | null = null
  if (mode === 'update') {
    const { data } = await service
      .from('marketplace_products')
      .select(
        'id, listing_id, global_slug, status, review_status, restricted_category, restricted_attested_at, department, product_type, name, description, source, source_url'
      )
      .eq('id', input.product_id!)
      .maybeSingle()
    if (!data || data.listing_id !== listing.id) return { error: 'Product not found.' }
    current = data
  } else {
    const refusal = await assertCanAddMarketplaceItem(listing.id, listing.tier, 'product')
    if (refusal) return refusal
  }

  // Variant ids must be this product's own.
  const { data: existingVariants } = current
    ? await service.from('product_variants').select('id').eq('product_id', current.id)
    : { data: [] as { id: string }[] }
  const ownIds = new Set((existingVariants ?? []).map((v) => v.id))
  if (input.variants.some((v) => v.id && !ownIds.has(v.id))) {
    return { error: 'Something went wrong. Reload the page and try again.' }
  }

  // Shipping: an existing profile on this page, a new one, or none yet.
  let shippingProfileId: string | null = null
  if (input.product_kind === 'physical') {
    const shipping = await resolveShippingProfile(service, listing.id, input)
    if ('error' in shipping) return { error: FIX_BELOW, fieldErrors: shipping.error }
    shippingProfileId = shipping.id
  }

  const restricted = restrictedCategoryFor(input.department, input.product_type)
  const attestedAt =
    restricted && input.restricted_attest
      ? current?.restricted_category === restricted && current.restricted_attested_at
        ? current.restricted_attested_at
        : new Date().toISOString()
      : null

  const prices = input.variants.filter((v) => v.is_active).map((v) => v.price)
  const fields = {
    name: input.name,
    description: input.description,
    department: input.department,
    product_type: input.product_type,
    tags: parseTags(input.tags),
    product_kind: input.product_kind,
    // Older readers still look at these two.
    price_cents: prices.length ? Math.min(...prices) : input.variants[0]!.price,
    shipping_options: input.product_kind === 'digital' ? 'digital' : 'shipping',
    compare_at_price_cents: input.compare_at_price,
    shipping_profile_id: shippingProfileId,
    return_policy_days: input.return_policy_days,
    return_policy_note: input.return_policy_note,
    restricted_category: restricted,
    restricted_attested_at: attestedAt,
    made_with_ai: input.product_kind === 'digital' && input.made_with_ai,
  }

  let productId: string
  let globalSlug: string
  if (current) {
    const { error } = await service.from('marketplace_products').update(fields).eq('id', current.id)
    if (error) return { error: 'Failed to save the product. Please try again.' }
    productId = current.id
    globalSlug = current.global_slug
  } else {
    const slug = (slugify(input.name) || `product-${Date.now().toString(36)}`).slice(0, 80)
    const { data: clash } = await service
      .from('marketplace_products')
      .select('id')
      .eq('listing_id', listing.id)
      .eq('slug', slug)
      .maybeSingle()
    const scoped = clash ? `${slug}-${Date.now().toString(36)}` : slug
    globalSlug = await uniqueGlobalSlug(service, `${listing.slug}-${scoped}`)
    const { data, error } = await service
      .from('marketplace_products')
      .insert({ ...fields, listing_id: listing.id, slug: scoped, global_slug: globalSlug, status: 'draft', created_by: user.id })
      .select('id')
      .single()
    if (error || !data) return { error: 'Failed to create the product. Please try again.' }
    productId = data.id
    trackServerEvent({
      event_name: 'product_created',
      entity_id: productId,
      entity_type: 'marketplace_product',
      user_id: user.id,
      properties: { listing_id: listing.id, product_kind: input.product_kind },
    })
  }

  const variantsSaved = await syncVariants(service, productId, input, ownIds)
  if (!variantsSaved) return { error: 'The product saved, but its variants did not. Please try again.' }

  let status = current?.status ?? 'draft'
  let reviewStatus = current?.review_status ?? 'pending'
  let problems: string[] | undefined

  if (mode === 'create' || input.intent === 'draft') {
    status = 'draft'
  } else {
    problems = await sendProblems(service, productId, input, shippingProfileId, restricted, current?.source ?? 'native')
    if (problems.length === 0) {
      // Shop sweep H3 + M9: what changed since the last save. On a live
      // product only flag words that weren't there before count: a person
      // already approved the old text.
      const words = restrictedWordFlags(input.name, input.description)
      const wordsBefore = new Set(current ? restrictedWordFlags(current.name, current.description) : [])
      const change = {
        categoryChanged: Boolean(
          current && (current.department !== input.department || current.product_type !== (input.product_type ?? null))
        ),
        restrictedChanged: (current?.restricted_category ?? null) !== restricted,
        flags: reviewStatus === 'approved' ? words.filter((w) => !wordsBefore.has(w)) : words,
        storeMismatch:
          current?.source === 'shopify' && current.source_url
            ? importStoreMismatch(current.source, current.source_url, await pageWebsite(service, listing.id))
            : false,
      }
      const outcome = await decideReview(service, listing.id, productId, reviewStatus as ReviewStatus, restricted, random, change)
      status = 'active'
      reviewStatus = outcome.reviewStatus
      const { error } = await service
        .from('marketplace_products')
        .update({
          status,
          review_status: outcome.reviewStatus,
          ...(outcome.approveNow ? { approved_at: new Date().toISOString(), approved_by: null } : {}),
        })
        .eq('id', productId)
      if (error) return { error: 'Failed to send the product for review. Please try again.' }
      if (outcome.queue) {
        await queueProductReview(service, { productId, userId: user.id, ...outcome.queue })
      }
      problems = undefined
    }
  }

  if (status === 'draft') {
    await service.from('marketplace_products').update({ status: 'draft' }).eq('id', productId)
  }

  revalidateProduct(productId, globalSlug)
  return { success: true, productId, globalSlug, status, reviewStatus, ...(problems?.length ? { problems } : {}) }
}

export async function archiveProduct(productId: string): Promise<{ success: true } | { error: string }> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'You must be signed in.' }

  const service = createServiceClient()
  const { data } = await service
    .from('marketplace_products')
    .select('id, global_slug, listings!inner(owner_user_id, deleted_at)')
    .eq('id', productId)
    .maybeSingle()
  const owner = data?.listings as { owner_user_id: string | null; deleted_at: string | null } | undefined
  if (!data || !owner || owner.owner_user_id !== user.id || owner.deleted_at) return { error: 'Product not found.' }

  const { error } = await service.from('marketplace_products').update({ status: 'archived' }).eq('id', productId)
  if (error) return { error: 'Failed to archive the product. Please try again.' }
  revalidateProduct(productId, data.global_slug)
  return { success: true }
}

export function revalidateProduct(productId: string, globalSlug: string): void {
  revalidatePath('/dashboard/products')
  revalidatePath(`/dashboard/products/${productId}/edit`)
  revalidatePath(`/marketplace/products/${globalSlug}`)
  revalidatePath('/marketplace/products')
  // Shop sweep: the Shop home and department pages show it too.
  revalidatePath('/marketplace', 'layout')
}

// ─── Pieces ─────────────────────────────────────────────────────────────────

async function resolveShippingProfile(
  service: Service,
  listingId: string,
  input: ProductSaveInput
): Promise<{ id: string | null } | { error: Record<string, string> }> {
  const choice = input.shipping_profile_id
  if (!choice) return { id: null }
  if (choice === 'new') {
    const made = await insertShippingProfile(service, listingId, {
      name: input.new_profile_name!,
      base_cents: input.new_profile_base,
      additional_item_cents: input.new_profile_additional,
      processing_days_min: Number(input.new_profile_days_min ?? 1),
      processing_days_max: Number(input.new_profile_days_max ?? 3),
    })
    if (!made) return { error: { new_profile_name: 'That shipping profile could not be saved.' } }
    return { id: made.id }
  }
  const { data } = await service
    .from('shipping_profiles')
    .select('id')
    .eq('id', choice)
    .eq('listing_id', listingId)
    .maybeSingle()
  if (!data) return { error: { shipping_profile_id: 'Choose a shipping profile from this page.' } }
  return { id: data.id }
}

/** Updates the variants the seller kept, adds new ones, deletes the rest. */
async function syncVariants(
  service: Service,
  productId: string,
  input: ProductSaveInput,
  ownIds: Set<string>
): Promise<boolean> {
  const rows = input.variants.map((v, position) => ({
    product_id: productId,
    option1_name: v.option1_value ? input.options[0]!.name : null,
    option1_value: v.option1_value || null,
    option2_name: v.option2_value ? input.options[1]!.name : null,
    option2_value: v.option2_value || null,
    sku: v.sku || null,
    price_cents: v.price,
    stock_mode: v.stock_mode,
    quantity: v.stock_mode === 'unlimited' ? 0 : v.quantity,
    low_stock_threshold: v.stock_mode === 'tracked' ? input.low_stock_threshold : null,
    position,
    is_active: v.is_active,
    looks_different: v.looks_different,
  }))

  const keep = new Set(input.variants.map((v) => v.id).filter((id): id is string => Boolean(id)))
  const gone = [...ownIds].filter((id) => !keep.has(id))
  if (gone.length) {
    const { error } = await service.from('product_variants').delete().in('id', gone)
    if (error) return false
  }

  for (const [i, v] of input.variants.entries()) {
    const { error } = v.id
      ? await service.from('product_variants').update(rows[i]!).eq('id', v.id).eq('product_id', productId)
      : await service.from('product_variants').insert(rows[i]!)
    if (error) return false
  }
  return true
}

/** What stops the product from going for review, read after the save. */
async function sendProblems(
  service: Service,
  productId: string,
  input: ProductSaveInput,
  shippingProfileId: string | null,
  restricted: string | null,
  source: string
): Promise<string[]> {
  const problems: string[] = []
  if (input.product_kind === 'physical') {
    const [{ data: photos }, { data: variants }] = await Promise.all([
      service
        .from('product_images')
        .select('kind, review_status, real_confirmed_at, variant_id')
        .eq('product_id', productId),
      service
        .from('product_variants')
        .select('id, is_active, looks_different, option1_value, option2_value')
        .eq('product_id', productId),
    ])
    problems.push(
      ...photoGateProblems(
        (photos ?? []) as GatePhoto[],
        (variants ?? []).map((v) => ({ ...v, label: variantLabel(v) }))
      )
    )
    if (!shippingProfileId) problems.push('Choose a shipping profile.')
    const stock = importStockProblem(source, input.product_kind, input.variants)
    if (stock) problems.push(stock)
  } else {
    // A file still being scanned doesn't hold the send: buyers get it once it
    // is clean (20270106). A flagged one has to go.
    const { data: files } = await service.from('product_files').select('scan_status').eq('product_id', productId)
    const list = files ?? []
    if (!list.some((f) => f.scan_status !== 'flagged')) problems.push('Add the file buyers will download.')
    if (list.some((f) => f.scan_status === 'flagged')) problems.push('Remove the file that did not pass our safety check.')
  }
  if (restricted && !input.restricted_attest) problems.push('Confirm you meet the conditions for this category.')
  return problems
}

/** The website on the owner's page (ticket 360's store-link check). */
async function pageWebsite(service: Service, listingId: string): Promise<string | null> {
  const { data } = await service.from('listing_details_business').select('website_url').eq('listing_id', listingId).maybeSingle()
  return data?.website_url ?? null
}

async function decideReview(
  service: Service,
  listingId: string,
  productId: string,
  current: ReviewStatus,
  restricted: string | null,
  random: () => number,
  change: { categoryChanged: boolean; restrictedChanged: boolean; flags: string[]; storeMismatch: boolean }
) {
  const [{ data: seller }, { data: queued }, restrictedBefore] = await Promise.all([
    service.from('seller_status').select('trust').eq('listing_id', listingId).maybeSingle(),
    service
      .from('moderation_queue')
      .select('id')
      .eq('entity_type', 'product')
      .eq('entity_id', productId)
      .eq('queue_type', 'product_review')
      .eq('status', 'pending')
      .limit(1),
    restricted
      ? service
          .from('marketplace_products')
          .select('id')
          .eq('listing_id', listingId)
          .eq('restricted_category', restricted)
          .eq('review_status', 'approved')
          .neq('id', productId)
          .limit(1)
          .then((r) => (r.data ?? []).length > 0)
      : Promise.resolve(false),
  ])
  return reviewOnSend({
    trust: (seller?.trust === 'trusted' ? 'trusted' : 'new') as SellerTrust,
    current,
    restricted: Boolean(restricted),
    restrictedApprovedBefore: restrictedBefore,
    alreadyQueued: (queued ?? []).length > 0,
    random,
    ...change,
  })
}
