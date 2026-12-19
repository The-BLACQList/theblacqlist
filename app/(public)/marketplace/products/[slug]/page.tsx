import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronRight } from 'lucide-react'

import { ClaimBrandLink } from '@/components/marketplace/ClaimBrandLink'
import { ReportListingButton } from '@/components/marketplace/ReportListingButton'
import { SellerDisclosureBlock } from '@/components/marketplace/SellerDisclosureBlock'
import { AddToListButton } from '@/components/marketplace/product/AddToListButton'
import { BuyBox } from '@/components/marketplace/product/BuyBox'
import { ShopItemCard } from '@/components/marketplace/home/ShopItemCard'
import { ShopRow } from '@/components/marketplace/home/ShopRow'
import { HERO_COPY, PAGE_COPY } from '@/components/marketplace/product/copy'
import { Gallery } from '@/components/marketplace/product/Gallery'
import { MeetMakerLink } from '@/components/marketplace/product/MeetMakerLink'
import { ProductWhereToBuy } from '@/components/marketplace/product/ProductWhereToBuy'
import { SaveItemButton } from '@/components/marketplace/saves/SaveItemButton'
import { UnavailableProduct } from '@/components/marketplace/product/UnavailableProduct'
import { ANALYTICS_EVENTS } from '@/lib/analytics/constants'
import { trackServerEvent } from '@/lib/analytics/server'
import { getAppUrl, isFeatureEnabled } from '@/lib/env'
import { shopperDepartmentLabel } from '@/lib/marketplace/departments'
import { loadProductPage, type DirectoryPage, type SellerPage } from '@/lib/marketplace/productPage'
import { fromPrice, rangeText } from '@/lib/marketplace/productPageShared'
import { shipsByLine } from '@/lib/marketplace/shipsBy'
import { departmentHref, productHref, type ShopItem } from '@/lib/marketplace/shopItem'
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

const textLink =
  'rounded-sm font-semibold text-brand-black underline underline-offset-2 hover:text-amber focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber'
const crumbLink =
  'rounded-sm text-charcoal-soft hover:text-brand-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber'

// Track 3c (founder pick "mix of b and c", 2026-12-15): Shop / department /
// item, in place of the old department chip.
function Breadcrumb({ department, name }: { department: SellerPage['department']; name: string }) {
  return (
    <nav aria-label={PAGE_COPY.crumbs} data-testid="product-crumbs">
      <ol className="flex min-w-0 items-center gap-1.5 font-body text-[13px]">
        <li className="shrink-0">
          <Link href="/marketplace" className={crumbLink}>
            {PAGE_COPY.shop}
          </Link>
        </li>
        {department && (
          <li className="flex shrink-0 items-center gap-1.5">
            <ChevronRight className="size-3.5 text-charcoal/30" aria-hidden="true" />
            <Link href={departmentHref(department)} className={crumbLink}>
              {shopperDepartmentLabel(department)}
            </Link>
          </li>
        )}
        <li className="flex min-w-0 items-center gap-1.5">
          <ChevronRight className="size-3.5 shrink-0 text-charcoal/30" aria-hidden="true" />
          <span aria-current="page" className="truncate text-charcoal">
            {name}
          </span>
        </li>
      </ol>
    </nav>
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
  return (
    <section aria-labelledby="about-item" className="border-t border-charcoal/10 pt-5">
      <h2 id="about-item" className="font-subhead text-sm font-bold text-brand-black">
        {PAGE_COPY.about}
      </h2>
      <p className="mt-2 whitespace-pre-line font-body text-sm leading-relaxed text-charcoal md:text-base">{text}</p>
    </section>
  )
}

/**
 * Photos on the left and the details on the right from a tablet up, the
 * photos staying in view while the details scroll. One column on a phone,
 * with the photos full width at the top.
 */
function ProductLayout({ gallery, children }: { gallery: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mt-4 grid grid-cols-1 gap-6 md:mt-6 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] md:gap-10 lg:gap-14">
      <div className="min-w-0 md:sticky md:top-24 md:self-start">{gallery}</div>
      <div className="min-w-0 space-y-5">{children}</div>
    </div>
  )
}

/** Track 3c: More From This Shop and You May Also Like, under the product. */
function ProductRows({
  moreTitle,
  moreHref,
  more,
  alsoLike,
  department,
}: {
  moreTitle: string
  moreHref?: string
  more: ShopItem[]
  alsoLike: ShopItem[]
  department: SellerPage['department']
}) {
  if (more.length === 0 && alsoLike.length === 0) return null
  return (
    <div className="mt-14 flex flex-col gap-12">
      <div data-testid="more-from-shop" className="contents">
        <ShopRow id="more-from-shop" title={moreTitle} moreHref={moreHref} moreLabel={PAGE_COPY.visitShop} count={more.length}>
          {more.slice(0, ROW_CARDS).map((item) => (
            <ShopItemCard key={`${item.kind}:${item.id}`} item={item} />
          ))}
        </ShopRow>
      </div>
      <div data-testid="also-like" className="contents">
        <ShopRow
          id="also-like"
          title={PAGE_COPY.alsoLike}
          moreHref={department ? departmentHref(department) : undefined}
          moreLabel={PAGE_COPY.seeDepartment}
          count={alsoLike.length}
        >
          {alsoLike.slice(0, ROW_CARDS).map((item) => (
            <ShopItemCard key={`${item.kind}:${item.id}`} item={item} />
          ))}
        </ShopRow>
      </div>
    </div>
  )
}

/** Five cards fill a computer row; ShopRow hides the fifth below that. */
const ROW_CARDS = 5

function SellerProduct({ product, signedIn, pageUrl }: { product: SellerPage; signedIn: boolean; pageUrl: string }) {
  const maker = product.shop.slug ? (
    <Link href={`/vendors/${product.shop.slug}`} className={textLink}>
      {HERO_COPY.meetMaker}
    </Link>
  ) : null
  const digital = product.productKind === 'digital'
  const ships = !digital && (product.delivery === 'shipping' || product.delivery === 'both')
  // Per request (no revalidate), so the date is today's.
  const shipsBy = ships && product.shipping ? shipsByLine(new Date(), product.shipping.processing_days_max) : null
  return (
    <>
      <Breadcrumb department={product.department} name={product.name} />
      <ProductLayout gallery={<Gallery photos={product.images} name={product.name} />}>
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-3">
            <h1 className="font-headline text-3xl leading-tight text-brand-black md:text-4xl">{product.name}</h1>
            <SaveItemButton kind="seller" id={product.id} name={product.name} variant="page" />
          </div>
          <MadeBy brand={product.shop.name} city={product.shop.city} maker={maker} />
        </div>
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
          shipsBy={shipsBy}
        />
        <Description text={product.description} />
        {/* Ticket 223: any shopper can report a product, signed in or not. */}
        <ReportListingButton productId={product.id} />
        {/* Ticket 224 (INFORM): the SQL function decides; null below $20,000 a year. */}
        {product.disclosure && <SellerDisclosureBlock disclosure={product.disclosure} />}
      </ProductLayout>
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
          photo={product.images[0]?.image.src ?? null}
        />
      </div>
      <ProductRows
        moreTitle={PAGE_COPY.moreFromShop(product.shop.name)}
        moreHref={product.shop.slug ? `/vendors/${product.shop.slug}` : undefined}
        more={product.more}
        alsoLike={product.alsoLike}
        department={product.department}
      />
    </>
  )
}

function DirectoryProduct({ product, pageUrl }: { product: DirectoryPage; pageUrl: string }) {
  const { brand } = product
  const city = [brand.city, brand.state].filter(Boolean).join(', ') || null
  const maker = brand.websiteUrl ? <MeetMakerLink productId={product.id} url={brand.websiteUrl} /> : null
  const photos = product.image ? [{ image: product.image, alt: product.name }] : []
  return (
    <>
      <Breadcrumb department={product.department} name={product.name} />
      <ProductLayout gallery={<Gallery photos={photos} name={product.name} />}>
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-3">
            <h1 className="font-headline text-3xl leading-tight text-brand-black md:text-4xl">
              {product.name}
              {product.sizeText && <span className="block font-body text-base font-normal text-charcoal-soft md:text-lg">{product.sizeText}</span>}
            </h1>
            <SaveItemButton kind="directory" id={product.id} name={product.name} variant="page" />
          </div>
          <MadeBy brand={brand.name} city={city} maker={maker} />
        </div>
        <div className="rounded-2xl bg-white p-5 ring-1 ring-charcoal/10">
          <p className="font-subhead text-2xl font-bold tabular-nums text-brand-black" data-testid="range">
            {rangeText(product.lowCents, product.highCents)}
          </p>
          <p className="mt-1 font-body text-xs text-charcoal-soft">{HERO_COPY.rangeNote}</p>
          <div className="mt-4 flex flex-wrap items-start gap-3">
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
        </div>
        <Description text={product.description} />
        <ClaimBrandLink slug={brand.slug} claimed={brand.claimed} />
      </ProductLayout>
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
          photo={product.image?.src ?? null}
        />
      </div>
      <ProductRows
        moreTitle={PAGE_COPY.moreFromShop(brand.name)}
        more={product.more}
        alsoLike={product.alsoLike}
        department={product.department}
      />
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
