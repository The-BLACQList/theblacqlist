import { notFound, redirect } from 'next/navigation'
import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'

import { requireOwner } from '@/lib/dashboard/guard'
import { createClient } from '@/lib/supabase/server'
import { sellingOpen } from '@/lib/marketplace/sellerAccess'
import { resolveMediaPath } from '@/lib/listings/coverImage'
import { toCreativeNear } from '@/components/dashboard/FindACreative'
import { ProductEditor, type EditorProduct } from '@/components/marketplace/editor/ProductEditor'
import type { EditorOption, EditorVariant } from '@/components/marketplace/editor/VariantsEditor'
import { ProductPhotos, type EditorPhoto } from '@/components/marketplace/editor/ProductPhotos'
import { ProductFilesPanel } from '@/components/marketplace/editor/ProductFilesPanel'
import { WhereToBuy } from '@/components/marketplace/stockists/WhereToBuy'
import { updateProductAction } from '@/lib/actions/marketplace/updateProduct'
import { variantLabel } from '@/lib/marketplace/productSchema'
import { STAGE_LABELS, productStage } from '@/lib/marketplace/productReview'
import type { ProductPhotoSlot } from '@/lib/marketplace/photoPolicy'
import type { AiKind } from '@/lib/media/aiGenerators'

interface Props {
  params: Promise<{ productId: string }>
  searchParams: Promise<{ created?: string }>
}

export const metadata: Metadata = { title: 'Edit Product | Dashboard' }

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
function optionsFrom(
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

export default async function EditProductPage({ params, searchParams }: Props) {
  if (!sellingOpen()) redirect('/dashboard/products')

  const { productId } = await params
  const { created } = await searchParams
  const owner = await requireOwner()
  const supabase = await createClient()

  const { data: product } = await supabase
    .from('marketplace_products')
    .select(
      `id, listing_id, product_kind, name, description, department, product_type, tags,
       compare_at_price_cents, shipping_profile_id, return_policy_days, return_policy_note,
       restricted_category, restricted_attested_at, made_with_ai, status, review_status, hidden_at,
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
  if (!product || !listing || listing.owner_user_id !== owner.user.id || listing.deleted_at) notFound()

  const [{ data: variantRows }, { data: imageRows }, { data: fileRows }, { data: profiles }] = await Promise.all([
    supabase
      .from('product_variants')
      .select(
        'id, option1_name, option1_value, option2_name, option2_value, price_cents, sku, stock_mode, quantity, is_active, looks_different, low_stock_threshold'
      )
      .eq('product_id', product.id)
      .order('position', { ascending: true }),
    supabase
      .from('product_images')
      .select('id, storage_path, kind, review_status, alt, variant_id, real_confirmed_at, provenance')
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
      .order('name', { ascending: true }),
  ])

  const variants = variantRows ?? []
  const editorVariants: EditorVariant[] = variants.map((v) => ({
    id: v.id,
    option1_value: v.option1_value,
    option2_value: v.option2_value,
    price: dollars(v.price_cents),
    sku: v.sku ?? '',
    stock_mode: v.stock_mode === 'unlimited' ? 'unlimited' : 'tracked',
    quantity: v.quantity,
    is_active: v.is_active,
    looks_different: v.looks_different,
  }))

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
      },
    ]
  })

  const kind = product.product_kind === 'digital' ? 'digital' : 'physical'
  const editorProduct: EditorProduct = {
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
  }

  // Keeps the Find a Creative line local (ticket 312).
  const pin = one<{ lat: unknown; lng: unknown }>(listing.listing_details_business)
  const creativeArea = {
    citySlug: one<{ slug: string }>(listing.cities)?.slug ?? null,
    near: toCreativeNear(pin?.lat, pin?.lng),
  }

  const stage = productStage(product.status, product.review_status, product.hidden_at)

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <Link
          href="/dashboard/products"
          className="inline-flex items-center gap-1.5 font-subhead text-xs text-charcoal-faint hover:text-charcoal mb-3"
        >
          <ArrowLeft className="size-3" aria-hidden="true" />
          Back to Products
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-headline text-2xl text-brand-black">Edit Product</h1>
          <span
            className="rounded-full bg-charcoal/10 px-2.5 py-0.5 font-subhead text-xs font-semibold text-charcoal"
            data-product-stage={stage}
          >
            {STAGE_LABELS[stage]}
          </span>
        </div>
        <p className="font-body text-sm text-charcoal-soft mt-0.5">
          {product.name} on {listing.name}
        </p>
      </div>

      {created === '1' && (
        <p role="status" className="rounded-lg bg-pale-lavender/60 px-4 py-3 font-body text-sm text-brand-black">
          Saved as a Draft. Add your photos{kind === 'digital' ? ' and the download file' : ''}, then send it for review.
        </p>
      )}

      <div className="rounded-xl border border-charcoal/10 bg-white p-6">
        <ProductPhotos
          productId={product.id}
          productKind={kind}
          photos={photos}
          variants={variants.map((v) => ({
            id: v.id,
            label: variantLabel(v),
            is_active: v.is_active,
            looks_different: v.looks_different,
          }))}
          creativeArea={creativeArea}
        />
      </div>

      {kind === 'digital' && (
        <div className="rounded-xl border border-charcoal/10 bg-white p-6">
          <ProductFilesPanel productId={product.id} files={fileRows ?? []} />
        </div>
      )}

      <div className="rounded-xl border border-charcoal/10 bg-white p-6">
        <ProductEditor
          action={updateProductAction}
          listings={[{ id: listing.id, name: listing.name }]}
          product={editorProduct}
          options={optionsFrom(variants)}
          variants={editorVariants}
          shippingProfiles={profiles ?? []}
        />
      </div>

      {/* Ticket 213: stores that carry it. A download has no shelf. */}
      {kind === 'physical' && (
        <div className="rounded-xl border border-charcoal/10 bg-white p-6">
          <WhereToBuy product={{ kind: 'marketplace', id: product.id }} returnPath={`/dashboard/products/${product.id}/edit`} />
        </div>
      )}
    </div>
  )
}
