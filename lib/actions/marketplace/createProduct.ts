'use server'

import { createClient, createServiceClient } from '@/lib/supabase/server'
import { trackServerEvent } from '@/lib/analytics/server'
import { SHOP_CLOSED_MESSAGE, VALID_SHIPPING_OPTIONS } from '@/lib/constants/marketplace'
import { isFeatureEnabled } from '@/lib/env'
import { assertCanAddMarketplaceItem } from '@/lib/marketplace/entitlements'
import { readDepartmentFields } from '@/lib/marketplace/departments'
import { globalSlugTaken } from '@/lib/marketplace/globalSlug'

// A product may be created live or held back, but never archived — archiving is
// an edit on something that already exists.
const CREATE_STATUSES = ['draft', 'active'] as const

type FieldErrors = Partial<Record<string, string>>

export type CreateProductState =
  | { success: true; productId: string; globalSlug: string; status: string }
  | { error: string; fieldErrors?: FieldErrors }
  | null

function generateSlug(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80)
}

function isValidUrl(url: string): boolean {
  return url.startsWith('https://') || url.startsWith('http://')
}

export async function createProductAction(
  _prev: unknown,
  formData: FormData
): Promise<CreateProductState> {
  // Ticket 308: the Shop is parked until after launch. Server Action ids are
  // callable without the page, so the switch is checked here too, before any
  // table is touched.
  if (!isFeatureEnabled('marketplaceOpen')) return { error: SHOP_CLOSED_MESSAGE }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return { error: 'You must be signed in to create a product.' }

  const listingId = formData.get('listing_id')?.toString().trim() ?? ''
  const name = formData.get('name')?.toString().trim() ?? ''
  const description = formData.get('description')?.toString().trim() || null
  const priceRaw = formData.get('price_cents')?.toString().trim() || null
  const compareRaw = formData.get('compare_at_price_cents')?.toString().trim() || null
  const priceDisplay = formData.get('price_display_text')?.toString().trim() || null
  const coverUrl = formData.get('cover_image_url')?.toString().trim() || null
  const categoryId = formData.get('category_id')?.toString().trim() || null
  const tagsRaw = formData.get('tags')?.toString().trim() || ''
  const shipping = formData.get('shipping_options')?.toString().trim() || 'shipping'
  const returnNote = formData.get('return_policy_note')?.toString().trim() || null
  const purchaseUrl = formData.get('external_purchase_url')?.toString().trim() || null
  // Absent means a caller that is not the create form. Fall back to 'draft': nothing
  // becomes publicly visible unless a human explicitly chose it. The form always
  // submits this field, and defaults its control to 'active'.
  const status = formData.get('status')?.toString().trim() || 'draft'

  // Ticket 211: department and type are required for new items.
  const dept = readDepartmentFields(formData, 'create')

  const fieldErrors: FieldErrors = { ...dept.errors }

  if (!listingId) fieldErrors.listing_id = 'Select a listing.'

  if (name.length < 2) fieldErrors.name = 'Name must be at least 2 characters.'
  else if (name.length > 200) fieldErrors.name = 'Name must be 200 characters or fewer.'

  const priceCents = priceRaw ? Math.round(parseFloat(priceRaw) * 100) : null
  if (priceRaw && (isNaN(priceCents!) || priceCents! <= 0)) {
    fieldErrors.price_cents = 'Enter a valid price greater than $0.'
  }

  const compareCents = compareRaw ? Math.round(parseFloat(compareRaw) * 100) : null
  if (compareRaw && (isNaN(compareCents!) || compareCents! <= 0)) {
    fieldErrors.compare_at_price_cents = 'Enter a valid compare-at price.'
  }
  if (priceCents && compareCents && compareCents <= priceCents) {
    fieldErrors.compare_at_price_cents = 'Compare-at price must be higher than the sale price.'
  }

  if (!VALID_SHIPPING_OPTIONS.includes(shipping as (typeof VALID_SHIPPING_OPTIONS)[number])) {
    fieldErrors.shipping_options = 'Select a valid fulfillment option.'
  }

  if (coverUrl && !isValidUrl(coverUrl)) {
    fieldErrors.cover_image_url = 'Image URL must start with https://'
  }
  if (purchaseUrl && !isValidUrl(purchaseUrl)) {
    fieldErrors.external_purchase_url = 'Purchase URL must start with https://'
  }

  if (!CREATE_STATUSES.includes(status as (typeof CREATE_STATUSES)[number])) {
    fieldErrors.status = 'Choose whether to publish this product or save it as a draft.'
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { error: 'Please fix the errors below.', fieldErrors }
  }

  // Verify user owns the listing. `tier` rides along because the marketplace
  // allowance is per listing, not per user.
  const { data: listing } = await supabase
    .from('listings')
    .select('id, slug, tier')
    .eq('id', listingId)
    .eq('owner_user_id', user.id)
    .is('deleted_at', null)
    .maybeSingle()

  if (!listing) {
    return {
      error: 'Listing not found or you do not have permission.',
      fieldErrors: { listing_id: 'Invalid listing.' },
    }
  }

  // Ownership is proven; now the plan. The "new product" page surfaces the same
  // allowance before the form, so reaching this refusal means the allowance was
  // spent between loading the page and submitting it.
  const refusal = await assertCanAddMarketplaceItem(listing.id, listing.tier, 'product')
  if (refusal) return refusal

  const tags = tagsRaw
    ? tagsRaw
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
    : []

  // Generate scoped slug
  let slug = generateSlug(name)
  if (!slug) slug = `product-${Date.now().toString(36)}`

  const { data: existingScoped } = await supabase
    .from('marketplace_products')
    .select('id')
    .eq('listing_id', listingId)
    .eq('slug', slug)
    .maybeSingle()

  if (existingScoped) slug = `${slug}-${Date.now().toString(36)}`

  // Generate globally unique slug
  let globalSlug = `${listing.slug}-${slug}`

  const serviceClient = createServiceClient()
  // Ticket 211: product URLs are shared with the brand directory, so the slug
  // must be free in both tables.
  if (await globalSlugTaken(serviceClient, globalSlug)) globalSlug = `${globalSlug}-${Date.now().toString(36)}`

  const { data: product, error: insertError } = await serviceClient
    .from('marketplace_products')
    .insert({
      listing_id: listingId,
      name,
      slug,
      global_slug: globalSlug,
      description,
      price_cents: priceCents,
      compare_at_price_cents: compareCents,
      price_display_text: priceDisplay,
      cover_image_url: coverUrl,
      category_id: categoryId || null,
      department: dept.department,
      product_type: dept.product_type,
      tags,
      shipping_options: shipping,
      return_policy_note: returnNote,
      external_purchase_url: purchaseUrl,
      status,
      created_by: user.id,
    })
    .select('id, global_slug')
    .single()

  if (insertError || !product) {
    return { error: 'Failed to create product. Please try again.' }
  }

  trackServerEvent({
    event_name: 'product_created',
    entity_id: product.id,
    entity_type: 'marketplace_product',
    user_id: user.id,
    properties: { listing_id: listingId },
  })

  return { success: true, productId: product.id, globalSlug: product.global_slug, status }
}
