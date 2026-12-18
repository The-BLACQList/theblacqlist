// =============================================================================
// The product workspace (redesign B, 2026-12-15)
// =============================================================================
// Everything the one-page product editor needs for a product that exists:
// the edit page and /dashboard/products/new?draft=<id> both read it, so a
// product looks the same before and after the quiet first save.
// =============================================================================

import { createServiceClient, type createClient } from '@/lib/supabase/server'
import { resolveMediaPath } from '@/lib/listings/coverImage'
import { toCreativeNear, type CreativeArea } from '@/components/dashboard/FindACreative'
import type { EditorProduct } from '@/components/marketplace/editor/ProductEditor'
import type { EditorOption, EditorVariant } from '@/components/marketplace/editor/VariantsEditor'
import type { EditorPhoto, EditorPhotoVariant } from '@/components/marketplace/editor/ProductPhotos'
import type { EditorFile } from '@/components/marketplace/editor/ProductFilesPanel'
import { variantLabel } from '@/lib/marketplace/productSchema'
import { productStage, type ProductStage } from '@/lib/marketplace/productReview'
import { RETURN_POLICIES, type ReturnPolicy } from '@/lib/marketplace/sellerSetup'
import type { ProductPhotoSlot } from '@/lib/marketplace/photoPolicy'
import type { AiKind } from '@/lib/media/aiGenerators'

type Supabase = Awaited<ReturnType<typeof createClient>>

/** The shop's return policy from the sell page, as the product's return days. */
export function returnDaysFor(policy: string | null | undefined): 0 | 14 | 30 | null {
  if (!(RETURN_POLICIES as readonly string[]).includes(policy ?? '')) return null
  return ({ none: 0, '14_days': 14, '30_days': 30 } as const)[policy as ReturnPolicy]
}

// One-to-one embeds can come back as an object or a 1-item array.
function one<T>(value: unknown): T | null {
  if (Array.isArray(value)) return (value[0] as T | undefined) ?? null
  return (value as T | null | undefined) ?? null
}

const dollars = (cents: number | null | undefined) => (cents == null ? '' : (cents / 100).toFixed(2))

function aiKindOf(provenance: unknown): AiKind | null {
  const kind = (provenance as { kind?: unknown } | null)?.kind
  return kind === 'generated' || kind === 'edited' ? kind : null
}

/** The option names and values, in the order the variant rows hold them. */
export function optionsFrom(
  variants: { option1_name: string | null; option1_value: string | null; option2_name: string | null; option2_value: string | null }[]
): EditorOption[] {
  const options: EditorOption[] = []
  for (const [n, nameKey, valueKey] of [
    [0, 'option1_name', 'option1_value'],
    [1, 'option2_name', 'option2_value'],
  ] as const) {
    const name = variants.find((v) => v[nameKey])?.[nameKey]
    if (!name) continue
    const values = [...new Set(variants.map((v) => v[valueKey]).filter((x): x is string => !!x))]
    options[n] = { name, values }
  }
  return options.filter(Boolean)
}

export interface ProductWorkspace {
  product: EditorProduct
  listing: { id: string; name: string }
  kind: 'physical' | 'digital'
  stage: ProductStage
  options: EditorOption[]
  variants: EditorVariant[]
  photos: EditorPhoto[]
  photoVariants: EditorPhotoVariant[]
  files: EditorFile[]
  shippingProfiles: { id: string; listing_id: string; name: string; base_cents: number }[]
  /** The return days the sell page set for the shop, when it set one. */
  shopReturnDays: 0 | 14 | 30 | null
  creativeArea: CreativeArea
  /** Brought in from a Shopify store (ticket 360). */
  imported: boolean
}

/** Loads a product the signed-in owner holds, or null when it isn't theirs. */
export async function loadProductWorkspace(
  supabase: Supabase,
  productId: string,
  ownerUserId: string
): Promise<ProductWorkspace | null> {
  const { data: product } = await supabase
    .from('marketplace_products')
    .select(
      `id, listing_id, product_kind, name, description, department, product_type, tags,
       compare_at_price_cents, shipping_profile_id, return_policy_days, return_policy_note,
       restricted_category, restricted_attested_at, made_with_ai, status, review_status, hidden_at, source,
       listings!inner(id, name, owner_user_id, deleted_at,
         cities!listings_city_id_fkey(slug),
         listing_details_business(lat, lng))`
    )
    .eq('id', productId)
    .maybeSingle()

  const listing = one<{
    id: string
    name: string
    owner_user_id: string | null
    deleted_at: string | null
    cities: unknown
    listing_details_business: unknown
  }>(product?.listings)
  if (!product || !listing || listing.owner_user_id !== ownerUserId || listing.deleted_at) return null

  const [{ data: variantRows }, { data: imageRows }, { data: fileRows }, { data: profiles }, { data: account }] =
    await Promise.all([
      supabase
        .from('product_variants')
        .select(
          'id, option1_name, option1_value, option2_name, option2_value, price_cents, sku, stock_mode, quantity, is_active, looks_different, low_stock_threshold'
        )
        .eq('product_id', product.id)
        .order('position', { ascending: true }),
      supabase
        .from('product_images')
        .select('id, storage_path, kind, review_status, alt, variant_id, real_confirmed_at, provenance, suggested_slot')
        .eq('product_id', product.id)
        .neq('review_status', 'removed')
        .order('position', { ascending: true }),
      supabase
        .from('product_files')
        .select('id, filename, bytes, scan_status')
        .eq('product_id', product.id)
        .order('created_at', { ascending: true }),
      supabase
        .from('shipping_profiles')
        .select('id, listing_id, name, base_cents')
        .eq('listing_id', product.listing_id)
        .order('is_default', { ascending: false })
        .order('name', { ascending: true }),
      // Seller accounts are read with the service role, as the sell page does,
      // and only after the ownership check above.
      createServiceClient().from('seller_accounts').select('return_policy').eq('listing_id', product.listing_id).maybeSingle(),
    ])

  const variants = variantRows ?? []
  const kind = product.product_kind === 'digital' ? 'digital' : 'physical'

  const photos: EditorPhoto[] = (imageRows ?? []).flatMap((img) => {
    const url = resolveMediaPath(img.storage_path)
    if (!url) return []
    return [
      {
        id: img.id,
        url,
        kind: img.kind as ProductPhotoSlot,
        review_status: img.review_status === 'held' ? 'held' : 'ok',
        alt: img.alt ?? '',
        variant_id: img.variant_id,
        confirmed: img.real_confirmed_at !== null,
        ai: aiKindOf(img.provenance),
        suggested: img.suggested_slot === 'main' || img.suggested_slot === 'real' ? img.suggested_slot : null,
      },
    ]
  })

  // Keeps the Find a Creative line local (ticket 312).
  const pin = one<{ lat: unknown; lng: unknown }>(listing.listing_details_business)

  return {
    product: {
      id: product.id,
      listing_id: product.listing_id,
      product_kind: kind,
      name: product.name,
      description: product.description ?? '',
      department: product.department ?? '',
      product_type: product.product_type ?? '',
      tags: Array.isArray(product.tags) ? (product.tags as string[]).join(', ') : '',
      compare_at_price: dollars(product.compare_at_price_cents),
      low_stock_threshold: variants.find((v) => v.low_stock_threshold != null)?.low_stock_threshold ?? null,
      shipping_profile_id: product.shipping_profile_id,
      return_policy_days: product.return_policy_days ?? 30,
      return_policy_note: product.return_policy_note ?? '',
      restricted_category: product.restricted_category,
      restricted_attested: product.restricted_attested_at !== null,
      made_with_ai: product.made_with_ai,
      status: product.status,
    },
    listing: { id: listing.id, name: listing.name },
    kind,
    stage: productStage(product.status, product.review_status, product.hidden_at),
    options: optionsFrom(variants),
    variants: variants.map((v) => ({
      id: v.id,
      option1_value: v.option1_value,
      option2_value: v.option2_value,
      price: dollars(v.price_cents),
      sku: v.sku ?? '',
      stock_mode: v.stock_mode === 'unlimited' ? 'unlimited' : 'tracked',
      quantity: v.quantity,
      is_active: v.is_active,
      looks_different: v.looks_different,
    })),
    photos,
    photoVariants: variants.map((v) => ({
      id: v.id,
      label: variantLabel(v),
      is_active: v.is_active,
      looks_different: v.looks_different,
    })),
    files: fileRows ?? [],
    shippingProfiles: profiles ?? [],
    shopReturnDays: returnDaysFor(account?.return_policy),
    creativeArea: {
      citySlug: one<{ slug: string }>(listing.cities)?.slug ?? null,
      near: toCreativeNear(pin?.lat, pin?.lng),
    },
    imported: product.source === 'shopify',
  }
}
