'use server'

// Redesign B (2026-12-15): the quiet first save. Once a seller types a product
// name, this makes the draft so photos can go on straight away, with no "save
// first, then photos" step. It takes the page, the kind and the name only.
// The shop's return policy and its first shipping profile come along, so the
// seller isn't asked twice. Everything else is saved by updateProductAction.

import { createClient, createServiceClient } from '@/lib/supabase/server'
import { SHOP_CLOSED_MESSAGE } from '@/lib/constants/marketplace'
import { sellingOpen } from '@/lib/marketplace/sellerAccess'
import { trackServerEvent } from '@/lib/analytics/server'
import { assertCanAddMarketplaceItem } from '@/lib/marketplace/entitlements'
import { uniqueGlobalSlug } from '@/lib/marketplace/globalSlug'
import { slugify } from '@/lib/marketplace/directorySchema'
import { PRODUCT_KINDS } from '@/lib/marketplace/productSchema'
import { returnDaysFor } from '@/lib/marketplace/productWorkspace'
import { revalidatePath } from 'next/cache'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type StartDraftResult = { productId: string } | { error: string; field?: 'listing_id' | 'name' }

export async function startProductDraftAction(input: {
  listing_id: string
  product_kind: string
  name: string
}): Promise<StartDraftResult> {
  if (!sellingOpen()) return { error: SHOP_CLOSED_MESSAGE }

  const name = String(input.name ?? '').trim()
  if (name.length < 2 || name.length > 200) return { error: 'Name must be at least 2 characters.', field: 'name' }
  if (!UUID_RE.test(String(input.listing_id ?? ''))) return { error: 'Choose a page.', field: 'listing_id' }
  const kind = (PRODUCT_KINDS as readonly string[]).includes(input.product_kind) ? input.product_kind : null
  if (!kind) return { error: 'Choose Physical or Digital.' }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'You must be signed in to save a product.' }

  const { data: listing } = await supabase
    .from('listings')
    .select('id, slug, tier')
    .eq('id', input.listing_id)
    .eq('owner_user_id', user.id)
    .is('deleted_at', null)
    .maybeSingle()
  if (!listing) return { error: 'Choose a page.', field: 'listing_id' }

  const refusal = await assertCanAddMarketplaceItem(listing.id, listing.tier, 'product')
  if (refusal) return { error: refusal.error }

  const service = createServiceClient()
  const [{ data: account }, { data: profiles }] = await Promise.all([
    service.from('seller_accounts').select('return_policy').eq('listing_id', listing.id).maybeSingle(),
    kind === 'physical'
      ? service.from('shipping_profiles').select('id').eq('listing_id', listing.id).order('name', { ascending: true }).limit(1)
      : Promise.resolve({ data: [] as { id: string }[] }),
  ])

  const slug = (slugify(name) || `product-${Date.now().toString(36)}`).slice(0, 80)
  const { data: clash } = await service
    .from('marketplace_products')
    .select('id')
    .eq('listing_id', listing.id)
    .eq('slug', slug)
    .maybeSingle()
  const scoped = clash ? `${slug}-${Date.now().toString(36)}` : slug
  const globalSlug = await uniqueGlobalSlug(service, `${listing.slug}-${scoped}`)

  const { data, error } = await service
    .from('marketplace_products')
    .insert({
      listing_id: listing.id,
      name,
      slug: scoped,
      global_slug: globalSlug,
      product_kind: kind,
      shipping_options: kind === 'digital' ? 'digital' : 'shipping',
      shipping_profile_id: profiles?.[0]?.id ?? null,
      return_policy_days: returnDaysFor(account?.return_policy) ?? 30,
      status: 'draft',
      created_by: user.id,
    })
    .select('id')
    .single()
  if (error || !data) return { error: 'Failed to save the draft. Please try again.' }

  trackServerEvent({
    event_name: 'product_created',
    entity_id: data.id,
    entity_type: 'marketplace_product',
    user_id: user.id,
    properties: { listing_id: listing.id, product_kind: kind, autosave: true },
  })
  revalidatePath('/dashboard/products')
  return { productId: data.id }
}
