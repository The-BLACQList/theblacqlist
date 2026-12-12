import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Package } from 'lucide-react'

import { ClaimBrandLink } from '@/components/marketplace/ClaimBrandLink'
import { ReportListingButton } from '@/components/marketplace/ReportListingButton'
import { SellerDisclosureBlock } from '@/components/marketplace/SellerDisclosureBlock'
import { AddToListButton } from '@/components/marketplace/product/AddToListButton'
import { BuyBox } from '@/components/marketplace/product/BuyBox'
import { HERO_COPY } from '@/components/marketplace/product/copy'
import { Gallery } from '@/components/marketplace/product/Gallery'
import { MeetMakerLink } from '@/components/marketplace/product/MeetMakerLink'
import { ProductWhereToBuy } from '@/components/marketplace/product/ProductWhereToBuy'
import { UnavailableProduct } from '@/components/marketplace/product/UnavailableProduct'
import { ANALYTICS_EVENTS } from '@/lib/analytics/constants'
import { trackServerEvent } from '@/lib/analytics/server'
import { getAppUrl, isFeatureEnabled } from '@/lib/env'
import { DEPARTMENT_LABELS } from '@/lib/marketplace/departments'
import { loadProductPage, type DirectoryPage, type SellerPage } from '@/lib/marketplace/productPage'
import { fromPrice, rangeText } from '@/lib/marketplace/productPageShared'
import { departmentHref, productHref } from '@/lib/marketplace/shopItem'
import { createClient } from '@/lib/supabase/server'

// =============================================================================
// Ticket 217: the product page. One route for both kinds of item (211 slugs):
// a seller item with its buy box (amended 2026-11-13: one cart, no outbound
// Buy), or a directory item with the brand's range and Where to Buy. A seller
// item that can't be bought now shows "This Item Is No Longer Available", a
// 200 with noindex. The whole page sits behind FEATURE_MARKETPLACE_OPEN.
//
// No `revalidate`: PublicHeader reads cookies, so this renders per request,
// and the view event below relies on that (ticket 241).
// =============================================================================

interface Props {
  params: Promise<{ slug: string }>
}

const FALLBACK_TITLE = 'Product | Shop'

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  if (!isFeatureEnabled('marketplaceOpen')) return { title: FALLBACK_TITLE }
  const { slug } = await params
  let page
  try {
    page = await loadProductPage(slug)
  } catch {
    return { title: FALLBACK_TITLE }
  }
  if (!page) return { title: FALLBACK_TITLE }
  if (page.kind === 'unavailable') {
    return { title: `${page.name} | Shop`, robots: { index: false, follow: true } }
  }
  const by = page.kind === 'seller' ? page.shop.name : page.brand.name
  return {
    title: `${page.name} | Shop`,
    description: page.description?.slice(0, 160) || `${page.name} by ${by} on The BLACQList Shop.`,
    alternates: { canonical: productHref(page.slug) },
  }
}

const chip =
  'inline-flex items-center rounded-full bg-[#f5f5f7] px-2.5 py-1 font-body text-[11px] font-medium text-charcoal hover:bg-charcoal/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber'
const textLink =
  'rounded-sm font-semibold text-brand-black underline underline-offset-2 hover:text-amber focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber'

function DepartmentChip({ department }: { department: SellerPage['department'] }) {
  if (!department) return null
  return (
    <Link href={departmentHref(department)} className={chip}>
      {DEPARTMENT_LABELS[department]}
    </Link>
  )
}

function MadeBy({ brand, city, maker }: { brand: string; city: string | null; maker: React.ReactNode }) {
  return (
    <p className="font-body text-sm text-charcoal" data-testid="made-by">
      Made by {brand}
      {city ? ` · ${city}` : ''}
      {maker ? <> · {maker}</> : null}
    </p>
  )
}

function Description({ text }: { text: string | null }) {
  if (!text) return null
  return <p className="whitespace-pre-line font-body text-sm leading-relaxed text-charcoal md:text-base">{text}</p>
}

function SellerProduct({ product, signedIn, pageUrl }: { product: SellerPage; signedIn: boolean; pageUrl: string }) {
  const maker = product.shop.slug ? (
    <Link href={`/vendors/${product.shop.slug}`} className={textLink}>
      {HERO_COPY.meetMaker}
    </Link>
  ) : null
  const digital = product.productKind === 'digital'
  const ships = !digital && (product.delivery === 'shipping' || product.delivery === 'both')
  return (
    <>
      <div className="grid grid-cols-[112px_minmax(0,1fr)] gap-x-4 gap-y-5 md:grid-cols-2 md:gap-x-10 lg:gap-x-14">
        <div className="md:row-span-2">
          <Gallery photos={product.images} name={product.name} />
        </div>
        <div className="min-w-0 space-y-2">
          <DepartmentChip department={product.department} />
          <h1 className="font-headline text-2xl leading-tight text-brand-black md:text-4xl">{product.name}</h1>
          <MadeBy brand={product.shop.name} city={product.shop.city} maker={maker} />
        </div>
        <div className="col-span-2 min-w-0 space-y-5 md:col-span-1 md:col-start-2">
          <Description text={product.description} />
          <BuyBox
            variants={product.variants}
            optionNames={product.optionNames}
            shopName={product.shop.name}
            productKind={product.productKind}
            delivery={product.delivery}
            shipping={product.shipping}
            returnPolicy={product.returnPolicy}
            returnNote={product.returnNote}
            formats={product.formats}
            signedIn={signedIn}
          />
          {/* Ticket 223: any shopper can report a product, signed in or not. */}
          <ReportListingButton productId={product.id} />
          {/* Ticket 224 (INFORM): the SQL function decides; null below $20,000 a year. */}
          {product.disclosure && <SellerDisclosureBlock disclosure={product.disclosure} />}
        </div>
      </div>
      <div className="mt-14">
        <ProductWhereToBuy
          kind="seller"
          productId={product.id}
          productSlug={product.slug}
          productName={product.name}
          brandName={product.shop.name}
          pageUrl={pageUrl}
          stockists={product.stockists}
          online={[]}
          seller={{ shopName: product.shop.name, priceText: fromPrice(product.variants), digital, ships }}
          pickup={product.pickup}
        />
      </div>
    </>
  )
}

function DirectoryProduct({ product, pageUrl }: { product: DirectoryPage; pageUrl: string }) {
  const { brand } = product
  const city = [brand.city, brand.state].filter(Boolean).join(', ') || null
  const maker = brand.websiteUrl ? <MeetMakerLink productId={product.id} url={brand.websiteUrl} /> : null
  return (
    <>
      <div className="grid grid-cols-[112px_minmax(0,1fr)] gap-x-4 gap-y-5 md:grid-cols-2 md:gap-x-10 lg:gap-x-14">
        <div className="md:row-span-2">
          <div className="relative aspect-square overflow-hidden rounded-2xl bg-[#f5f5f7]">
            {product.image ? (
              <Image
                src={product.image.src}
                unoptimized={product.image.unoptimized}
                alt={product.name}
                fill
                priority
                sizes="(max-width: 768px) 112px, 50vw"
                className="object-contain p-2 md:p-6"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center">
                <Package className="size-10 text-charcoal/20 md:size-16" aria-hidden="true" />
              </div>
            )}
          </div>
        </div>
        <div className="min-w-0 space-y-2">
          <DepartmentChip department={product.department} />
          <h1 className="font-headline text-2xl leading-tight text-brand-black md:text-4xl">
            {product.name}
            {product.sizeText && <span className="block font-body text-base font-normal text-charcoal-soft md:text-lg">{product.sizeText}</span>}
          </h1>
          <MadeBy brand={brand.name} city={city} maker={maker} />
        </div>
        <div className="col-span-2 min-w-0 space-y-5 md:col-span-1 md:col-start-2">
          <Description text={product.description} />
          <div>
            <p className="font-subhead text-2xl font-bold tabular-nums text-brand-black" data-testid="range">
              {rangeText(product.lowCents, product.highCents)}
            </p>
            <p className="mt-1 font-body text-xs text-charcoal-soft">{HERO_COPY.rangeNote}</p>
          </div>
          <div className="flex flex-wrap items-start gap-3">
            <div className="hidden md:block">
              <AddToListButton name={product.name} brand={brand.name} />
            </div>
            <a
              href="#where-to-buy"
              className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-white px-6 font-subhead text-sm font-bold text-brand-black ring-1 ring-brand-black hover:bg-off-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
            >
              {HERO_COPY.seeWhere}
            </a>
          </div>
          <ClaimBrandLink slug={brand.slug} claimed={brand.claimed} />
        </div>
      </div>
      <div className="mt-14">
        <ProductWhereToBuy
          kind="directory"
          productId={product.id}
          productSlug={product.slug}
          productName={product.name}
          brandName={brand.name}
          pageUrl={pageUrl}
          stockists={product.stockists}
          online={product.online}
          seller={null}
          pickup={null}
        />
      </div>
      {/* Phone: Add to My List stays in reach at the bottom. */}
      <div
        className="fixed inset-x-0 bottom-0 z-30 border-t border-charcoal/10 bg-white/95 px-4 py-3 backdrop-blur md:hidden"
        style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
        data-testid="list-bar"
      >
        <AddToListButton name={product.name} brand={brand.name} variant="bar" />
      </div>
    </>
  )
}

export default async function ProductPage({ params }: Props) {
  if (!isFeatureEnabled('marketplaceOpen')) notFound()
  const { slug } = await params
  // A failed read throws ProductLoadError: error.tsx shows Try Again.
  const product = await loadProductPage(slug)
  if (!product) notFound()

  if (product.kind === 'unavailable') return <UnavailableProduct page={product} />

  const pageUrl = `${getAppUrl()}${productHref(product.slug)}`

  if (product.kind === 'seller') {
    // Ticket 241: one view per open, sent from the server. The owner's
    // Storefront numbers join marketplace_products.listing_id.
    trackServerEvent({
      event_name: ANALYTICS_EVENTS.MARKETPLACE_PRODUCT_VIEWED,
      entity_id: product.id,
      entity_type: 'product',
      properties: { listing_id: product.shop.listingId },
    })
  }

  const signedIn =
    product.kind === 'seller'
      ? await createClient()
          .then((supabase) => supabase.auth.getUser())
          .then(({ data }) => !!data.user)
          .catch(() => false)
      : false

  return (
    <div className="min-h-screen bg-cream pb-28 md:pb-0" data-testid="product-page" data-kind={product.kind}>
      <div className="mx-auto max-w-6xl px-4 py-6 md:px-6 md:py-10 lg:px-8">
        {product.kind === 'seller' ? (
          <SellerProduct product={product} signedIn={signedIn} pageUrl={pageUrl} />
        ) : (
          <DirectoryProduct product={product} pageUrl={pageUrl} />
        )}
      </div>
    </div>
  )
}
