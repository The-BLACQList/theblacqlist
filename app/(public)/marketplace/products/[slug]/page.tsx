import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import Link from 'next/link'
import { Package, ArrowLeft } from 'lucide-react'
import Image from 'next/image'

import { createClient, createServiceClient } from '@/lib/supabase/server'
import {
  isShopSelling,
  PURCHASABLE_PRODUCTS_VIEW,
  type PurchasableNonNull,
} from '@/lib/marketplace/purchasable'
import { resolveRemoteImage } from '@/lib/listings/coverImage'
import { trackServerEvent } from '@/lib/analytics/server'
import { ANALYTICS_EVENTS } from '@/lib/analytics/constants'
import { ReportListingButton } from '@/components/marketplace/ReportListingButton'
import { SellerDisclosureBlock } from '@/components/marketplace/SellerDisclosureBlock'
import type { SellerDisclosure } from '@/lib/marketplace/inform'
import { AddToCart } from '@/components/marketplace/cart/AddToCart'
import { loadAddToCartOptions } from '@/lib/marketplace/cart/catalog'

interface Props {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  if (!isShopSelling()) return { title: 'Product | Shop' }
  const serviceClient = createServiceClient()
  const { data } = await serviceClient
    .from(PURCHASABLE_PRODUCTS_VIEW)
    .select('name, description')
    .eq('global_slug', slug)
    .maybeSingle()

  if (!data) return { title: 'Product | Shop' }

  return {
    title: `${data.name} | Shop`,
    description: data.description ?? `Shop ${data.name} on The BLACQList Shop.`,
  }
}

// No `revalidate` (it was 1800 until ticket 241): PublicHeader reads cookies
// in the root layout, so this page renders per request anyway, and the view
// event below relies on that.

export default async function ProductDetailPage({ params }: Props) {
  const { slug } = await params
  // Ticket 221: a product that can't be bought now (draft, in review, sold
  // out, seller not set up, page below Growth) is a 404, and so is every
  // product until the cart is on. lib/marketplace/purchasable.ts.
  if (!isShopSelling()) notFound()
  const serviceClient = createServiceClient()

  const { data: product } = await serviceClient
    .from(PURCHASABLE_PRODUCTS_VIEW)
    .select('*, listings!inner(id, name, slug, trust_tier)')
    .eq('global_slug', slug)
    .maybeSingle()
    .overrideTypes<PurchasableNonNull>()

  if (!product) notFound()

  // Ticket 241: one view per open, sent from the server like the listing
  // page_view, so a visitor can't inflate it through /api/analytics. The
  // owner's Storefront numbers read it by joining marketplace_products.listing_id, never
  // the listing_id property.
  trackServerEvent({
    event_name: ANALYTICS_EVENTS.MARKETPLACE_PRODUCT_VIEWED,
    entity_id: product.id,
    entity_type: 'product',
    properties: { listing_id: product.listing_id },
  })

  // Ticket 224 (INFORM): a seller at $20,000 a year shows its details here.
  // The SQL function decides; it returns null below that.
  // Ticket 225: Add to Cart, until 217's buy box takes its place.
  const [{ data: disclosure }, cartOptions, signedIn] = await Promise.all([
    serviceClient.rpc('marketplace_seller_disclosure', { p_listing_id: product.listing_id }),
    loadAddToCartOptions(serviceClient, product.id),
    createClient()
      .then((supabase) => supabase.auth.getUser())
      .then(({ data }) => !!data.user),
  ])

  type ListingRef = { id: string; name: string; slug: string; trust_tier: string } | null
  const listing = product.listings as ListingRef

  function formatPrice(cents: number): string {
    return (cents / 100).toLocaleString('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0,
    })
  }

  const priceLabel =
    product.price_display_text ??
    (product.min_price_cents ? formatPrice(product.min_price_cents) : 'Contact for pricing')

  const compareLabel = product.compare_at_price_cents
    ? formatPrice(product.compare_at_price_cents)
    : null

  // See ProductCard: owner-supplied host, may not be optimizable.
  const cover = resolveRemoteImage(product.cover_image_url)

  const shippingLabel: Record<string, string> = {
    shipping: 'Ships nationwide',
    pickup: 'Pickup only',
    both: 'Ships + pickup',
    digital: 'Digital delivery',
    none: 'No shipping',
  }

  return (
    <div className="min-h-screen bg-cream">
      <div className="max-w-5xl mx-auto px-4 md:px-6 lg:px-8 py-8">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="mb-6">
          <ol className="flex items-center gap-1.5 font-body text-xs text-charcoal-faint">
            <li>
              <Link href="/marketplace" className="hover:text-charcoal">
                Shop
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li>
              <Link href="/marketplace/products" className="hover:text-charcoal">
                Products
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li className="text-charcoal truncate max-w-[200px]" aria-current="page">
              {product.name}
            </li>
          </ol>
        </nav>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-12">
          {/* Image */}
          <div className="aspect-square rounded-xl bg-pale-lavender overflow-hidden relative">
            {cover ? (
              <Image
                src={cover.src}
                unoptimized={cover.unoptimized}
                alt={product.name}
                fill
                sizes="(max-width: 768px) 100vw, 50vw"
                className="object-cover"
                priority
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <Package className="size-16 text-charcoal/20" aria-hidden="true" />
              </div>
            )}
          </div>

          {/* Details */}
          <div className="space-y-5">
            {/* Vendor */}
            {listing && (
              <p className="font-subhead text-sm text-charcoal-soft">
                Sold by{' '}
                <Link
                  href={`/vendors/${listing.slug}`}
                  className="font-semibold text-brand-black hover:text-amber"
                >
                  {listing.name}
                </Link>
              </p>
            )}

            <h1 className="font-headline text-3xl text-brand-black">{product.name}</h1>

            {/* Price */}
            <div className="flex items-baseline gap-3">
              <span className="font-subhead text-2xl font-bold text-brand-black">{priceLabel}</span>
              {compareLabel && (
                <span className="font-body text-base text-charcoal-faint line-through">
                  {compareLabel}
                </span>
              )}
            </div>

            {cartOptions.length > 0 && <AddToCart options={cartOptions} signedIn={signedIn} />}

            {/* Description */}
            {product.description && (
              <div className="rounded-xl bg-white border border-charcoal/10 p-5">
                <h2 className="font-subhead text-xs font-semibold uppercase tracking-wide text-charcoal-soft mb-2">
                  About This Product
                </h2>
                <p className="font-body text-sm text-charcoal leading-relaxed whitespace-pre-line">
                  {product.description}
                </p>
              </div>
            )}

            {/* Tags */}
            {product.tags && product.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {product.tags.map((tag) => (
                  <span
                    key={tag}
                    className="px-2 py-0.5 rounded-full bg-pale-lavender font-subhead text-xs text-charcoal-soft"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}

            {/* Shipping + return policy */}
            <div className="space-y-2 pt-2 border-t border-charcoal/10">
              <p className="font-body text-xs text-charcoal-soft">
                <span className="font-semibold text-charcoal">Fulfillment:</span>{' '}
                {shippingLabel[product.shipping_options] ?? product.shipping_options}
              </p>
              {product.return_policy_note && (
                <p className="font-body text-xs text-charcoal-soft">
                  <span className="font-semibold text-charcoal">Returns:</span>{' '}
                  {product.return_policy_note}
                </p>
              )}
            </div>

            {disclosure && <SellerDisclosureBlock disclosure={disclosure as unknown as SellerDisclosure} />}

            {/* Back link */}
            <Link
              href="/marketplace/products"
              className="inline-flex items-center gap-1.5 font-subhead text-xs text-charcoal-faint hover:text-charcoal mt-2"
            >
              <ArrowLeft className="size-3" aria-hidden="true" />
              Back to Products
            </Link>

            {/* Ticket 223: any shopper can report a product, signed in or not. */}
            <div className="pt-2">
              <ReportListingButton productId={product.id} />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
