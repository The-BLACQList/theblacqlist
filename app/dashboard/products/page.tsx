import type { Metadata } from 'next'
import Link from 'next/link'
import { Plus, Package, ChevronLeft, ChevronRight, ArrowRight, Download } from 'lucide-react'

import { requireOwner } from '@/lib/dashboard/guard'
import { isFeatureEnabled } from '@/lib/env'
import { sellingOpen } from '@/lib/marketplace/sellerAccess'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { CreatedBanner } from '@/components/marketplace/CreatedBanner'
import { HiddenContentNotice } from '@/components/dashboard/HiddenContentNotice'
import { sellsPublicly } from '@/lib/marketplace/visibility'
import { growthIsOpen } from '@/lib/marketplace/entitlements'
import { STOREFRONT_HIDDEN_FOOTNOTE } from '@/lib/stripe/downgrade'
import { STAGE_LABELS, productStage, type ProductStage } from '@/lib/marketplace/productReview'
import { openProofRequests } from '@/lib/marketplace/proofPhotos'
import { formatNoticeDate } from '@/lib/marketplace/moderation'
import { formatCartCents } from '@/lib/marketplace/cart/build'
import {
  PRODUCT_TABS,
  PRODUCT_TAB_EMPTY,
  PRODUCT_TAB_LABELS,
  inTab,
  listHref,
  matchesQuery,
  pageOf,
  parseListParams,
  productPrice,
  productStock,
  quickEditVariant,
  sortProducts,
  tabCounts,
  type ListProduct,
  type ListVariant,
} from '@/lib/marketplace/productsList'
import { ProofUploadCard } from '@/components/marketplace/ProofUploadCard'
import { ProductsManager, type ManagedRow } from '@/components/marketplace/sell/ProductsManager'
import { ProductsToolbar } from '@/components/marketplace/sell/ProductsToolbar'
import { ProductsView } from '@/components/signed-in/shop/ProductsView'

// ======================================================================
export const metadata: Metadata = { title: 'Products | Dashboard' }
export const dynamic = 'force-dynamic'

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

// Ticket 222: what the seller sees is the stage (status plus review), not
// the raw status column.
const STAGE_STYLES: Record<ProductStage, string> = {
  live: 'bg-green-100 text-green-700',
  in_review: 'bg-pale-lavender text-charcoal',
  not_approved: 'bg-red-50 text-red-700',
  draft: 'bg-charcoal/10 text-charcoal-soft',
  archived: 'bg-amber-100 text-amber-700',
  hidden: 'bg-red-50 text-red-700',
}

const GOLD_BUTTON =
  'inline-flex min-h-[44px] items-center gap-2 rounded-full bg-amber-gold px-5 font-subhead text-sm font-bold text-brand-black hover:bg-light-gold transition-colors'

const QUIET_BUTTON =
  'inline-flex min-h-[44px] items-center gap-2 rounded-full border border-charcoal/15 bg-white px-5 font-subhead text-sm font-semibold text-brand-black hover:bg-off-white transition-colors'

type ProductRow = ListProduct & {
  listing_id: string
  global_slug: string
  product_kind: string
  price_display_text: string | null
  cover_image_url: string | null
}

export default async function DashboardProductsPage({ searchParams }: Props) {
  const owner = await requireOwner()
  const supabase = await createClient()
  const raw = await searchParams
  const created = typeof raw.created === 'string' ? raw.created : undefined
  const archived = raw.archived === '1'
  const params = parseListParams(raw)
  // Ticket 222: the editor writes the cart catalog, so adding and editing wait
  // for selling to open: with the Shop, or before it with FEATURE_SELLER_SETUP.
  const editorOpen = sellingOpen()
  // A live product's public page exists only once the Shop is open.
  const shopOpen = isFeatureEnabled('marketplaceOpen')

  const { data: listings } = await supabase
    .from('listings')
    .select('id, name, tier')
    .eq('owner_user_id', owner.user.id)
    .is('deleted_at', null)
    .order('name')

  const pages = listings ?? []
  const chosen = params.listing ? (pages.find((l) => l.id === params.listing) ?? null) : null
  const listingIds = chosen ? [chosen.id] : pages.map((l) => l.id)
  const listingNameById: Record<string, string> = {}
  for (const l of pages) listingNameById[l.id] = l.name
  // Ticket 105: a page below Growth keeps its items, hidden from the public.
  const hiddenListingIds = new Set(pages.filter((l) => !sellsPublicly(l.tier)).map((l) => l.id))

  const { data: rows } =
    listingIds.length > 0
      ? await supabase
          .from('marketplace_products')
          .select(
            `id, name, global_slug, status, review_status, hidden_at, price_cents, price_display_text, listing_id,
             product_kind, product_type, cover_image_url, updated_at,
             product_variants(id, price_cents, option1_value, option2_value, sku, stock_mode, quantity, low_stock_threshold, is_active)`
          )
          .in('listing_id', listingIds)
          .order('updated_at', { ascending: false })
      : { data: [] }

  const products: (ProductRow & { hidden: boolean })[] = (rows ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    status: p.status,
    stage: productStage(p.status, p.review_status, p.hidden_at),
    product_type: p.product_type,
    price_cents: p.price_cents,
    updated_at: p.updated_at,
    variants: (p.product_variants ?? []) as ListVariant[],
    listing_id: p.listing_id,
    global_slug: p.global_slug,
    product_kind: p.product_kind,
    price_display_text: p.price_display_text,
    cover_image_url: p.cover_image_url,
    hidden: p.status === 'active' && hiddenListingIds.has(p.listing_id),
  }))

  // Ticket 223 (+355): Proof Photo requests and a paused shop. Both tables
  // are team-only, so the service client reads them for this owner's rows.
  const service = createServiceClient()
  const proofs = editorOpen ? await openProofRequests(service, products.map((p) => p.id)) : []
  const { data: standing } =
    listingIds.length > 0
      ? await service.from('seller_status').select('listing_id, suspended_at').in('listing_id', listingIds)
      : { data: [] }
  const paused = (standing ?? []).some((s) => s.suspended_at !== null)
  const productById = new Map(products.map((p) => [p.id, p]))

  const hiddenCount = products.filter((x) => x.hidden).length
  // Hidden items sit on pages below Growth, so Growth shows them again (ticket 143).
  const offerGrowth = hiddenCount > 0 && (await growthIsOpen())

  const counts = tabCounts(products)
  const matching = sortProducts(
    products.filter((p) => inTab(p, params.tab) && matchesQuery(p, params.q)),
    params.sort
  )
  const view = pageOf(matching, params.page)
  const multiPage = pages.length > 1

  const managed: ManagedRow[] = view.rows.map((p) => {
    const stock = productStock(p.variants)
    const price = productPrice(p)
    const prices = new Set(p.variants.filter((v) => v.is_active).map((v) => v.price_cents))
    const quick = quickEditVariant(p.variants)
    return {
      id: p.id,
      name: p.name,
      stage: p.stage,
      stageLabel: STAGE_LABELS[p.stage],
      stageClass: STAGE_STYLES[p.stage],
      hiddenOnPage: p.hidden,
      thumb: p.cover_image_url,
      priceLabel: p.price_display_text ?? (price === null ? 'No Price Yet' : `${prices.size > 1 ? 'From ' : ''}${formatCartCents(price)}`),
      stockLabel:
        p.product_kind === 'digital'
          ? 'Digital Download'
          : stock.total === null
            ? 'Unlimited Stock'
            : `${stock.total} in Stock`,
      stockFlag: p.status === 'active' && stock.state !== 'ok' ? stock.state : null,
      updatedLabel: new Date(p.updated_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' }),
      listingName: multiPage && !chosen ? (listingNameById[p.listing_id] ?? null) : null,
      editHref: `/dashboard/products/${p.id}/edit`,
      viewHref: shopOpen && p.stage === 'live' && !p.hidden && p.global_slug ? `/marketplace/products/${p.global_slug}` : null,
      archived: p.stage === 'archived',
      quick: quick
        ? {
            price: (quick.price_cents / 100).toFixed(2),
            quantity: quick.stock_mode === 'unlimited' ? null : String(quick.quantity),
          }
        : null,
    }
  })

  const addHref = chosen ? `/dashboard/products/new?listing=${chosen.id}` : '/dashboard/products/new'
  const importHref = chosen ? `/dashboard/products/import?listing=${chosen.id}` : '/dashboard/products/import'
  const hiddenNotice = (
    <HiddenContentNotice
      counts={hiddenCount > 0 ? [{ kind: 'products', hidden: hiddenCount, limit: 0 }] : []}
      footnote={STOREFRONT_HIDDEN_FOOTNOTE}
      offerGrowth={offerGrowth}
    />
  )
  const proofCards = proofs.map((r) => {
    const p = productById.get(r.product_id)
    if (!p) return null
    return (
      <ProofUploadCard
        key={r.id}
        requestId={r.id}
        productName={p.name}
        shopName={listingNameById[p.listing_id] ?? ''}
        dueLabel={formatNoticeDate(new Date(r.due_at))}
        note={r.note}
        status={r.status}
        late={r.overdue_at !== null}
      />
    )
  })

  if (isFeatureEnabled('signedInRefresh'))
    return (
      <ProductsView
        created={created}
        archived={archived}
        paused={paused}
        hiddenNotice={hiddenNotice}
        proofs={proofCards}
        editorOpen={editorOpen}
        pages={pages}
        chosenId={chosen?.id ?? null}
        params={params}
        total={products.length}
        counts={counts}
        matching={matching.length}
        rows={managed}
        view={view}
        addHref={addHref}
        importHref={importHref}
      />
    )

  const chipClass = (on: boolean) =>
    `inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 font-subhead text-xs font-semibold ${
      on ? 'border-amber-gold bg-amber-50 text-brand-black' : 'border-charcoal/15 bg-white text-charcoal hover:bg-off-white'
    }`

  return (
    <div className="max-w-4xl space-y-5 pb-24" data-testid="products-page">
      <CreatedBanner status={created} kind="product" />
      {archived && (
        <p role="status" className="rounded-lg bg-pale-lavender/60 px-4 py-3 font-body text-sm text-brand-black">
          Product Archived. It is hidden from the Shop and nothing was deleted.
        </p>
      )}
      {hiddenNotice}

      {paused && (
        <p role="status" className="rounded-lg bg-red-50 px-4 py-3 font-body text-sm text-red-800" data-shop-paused="">
          Your Shop Is Paused. Your products are out of the Shop after 3 strikes. Please still ship any open orders.
          Reply to our email if you think this is a mistake.
        </p>
      )}

      {proofCards}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-headline text-2xl text-brand-black">Products</h1>
          <p className="mt-0.5 font-body text-sm text-charcoal-soft">Add, edit and restock what you sell in the Shop.</p>
        </div>
        {editorOpen && (
          <div className="flex flex-wrap gap-2">
            <Link href={importHref} className={QUIET_BUTTON} data-testid="products-import">
              <Download className="size-4 shrink-0" aria-hidden="true" />
              Import from Shopify
            </Link>
            <Link href={addHref} className={GOLD_BUTTON} data-testid="products-add">
              <Plus className="size-4 shrink-0" aria-hidden="true" />
              Add Product
            </Link>
          </div>
        )}
      </div>

      {multiPage && (
        <nav aria-label="Choose a Page" className="flex flex-wrap gap-2" data-testid="products-page-chooser">
          <Link href={listHref({ ...params, listing: null, page: 1 })} aria-current={!chosen ? 'page' : undefined} className={chipClass(!chosen)}>
            Your Pages
          </Link>
          {pages.map((l) => (
            <Link
              key={l.id}
              href={listHref({ ...params, listing: l.id, page: 1 })}
              aria-current={chosen?.id === l.id ? 'page' : undefined}
              className={chipClass(chosen?.id === l.id)}
            >
              {l.name}
            </Link>
          ))}
        </nav>
      )}

      {editorOpen && products.length < 3 && (
        <Link
          href={importHref}
          className="group flex flex-col gap-4 rounded-2xl border border-charcoal/10 bg-white p-6 transition-colors hover:border-amber-gold sm:flex-row sm:items-center sm:p-8"
          data-testid="products-import-card"
        >
          <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-amber-50 text-brand-black" aria-hidden="true">
            <Download className="size-6" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-headline text-xl text-brand-black">Bring Your Shopify Products</span>
            <span className="mt-1 block max-w-xl font-body text-sm text-charcoal-soft">
              Already selling on Shopify? Bring your products over in a few minutes. They come in as drafts, so nothing
              goes live until you finish each one.
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 font-subhead text-sm font-bold text-brand-black">
            Start Import
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </span>
        </Link>
      )}

      {products.length === 0 ? (
        <div className="rounded-2xl border border-charcoal/10 bg-white py-16 text-center">
          <Package className="mx-auto mb-4 size-12 text-charcoal/20" aria-hidden="true" />
          <p className="font-headline text-lg text-brand-black">No Products Yet</p>
          <p className="mx-auto mt-2 max-w-xs font-body text-sm text-charcoal-soft">
            Add your first product to start selling in the Shop.
          </p>
          {editorOpen && (
            <Link href={addHref} className={`${GOLD_BUTTON} mt-5`}>
              <Plus className="size-4 shrink-0" aria-hidden="true" />
              Add Your First Product
            </Link>
          )}
        </div>
      ) : (
        <>
          <nav aria-label="Product Status" className="-mx-1 overflow-x-auto px-1 pb-1" data-testid="products-tabs">
            <ul className="flex gap-2">
              {PRODUCT_TABS.filter((t) => t === 'all' || t === params.tab || counts[t] > 0).map((t) => (
                <li key={t}>
                  <Link
                    href={listHref(params, { tab: t, page: 1 })}
                    aria-current={params.tab === t ? 'page' : undefined}
                    className={chipClass(params.tab === t)}
                    data-testid={`products-tab-${t}`}
                  >
                    {PRODUCT_TAB_LABELS[t]}
                    <span className="rounded-full bg-charcoal/10 px-1.5 text-[11px] tabular-nums" data-count={counts[t]}>
                      {counts[t]}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <ProductsToolbar params={params} />

          {matching.length === 0 ? (
            <div className="rounded-2xl border border-charcoal/10 bg-white py-12 text-center" data-testid="products-empty">
              <p className="font-headline text-lg text-brand-black">
                {params.q ? `No Products Match “${params.q}”` : PRODUCT_TAB_EMPTY[params.tab]}
              </p>
              {(params.q || params.tab !== 'all') && (
                <Link
                  href={listHref(params, { q: '', tab: 'all', page: 1 })}
                  className="mt-3 inline-flex font-subhead text-sm font-semibold text-brand-black underline"
                >
                  See Your Products
                </Link>
              )}
            </div>
          ) : (
            <ProductsManager key={`${params.tab}-${params.q}-${params.sort}-${view.page}`} rows={managed} editorOpen={editorOpen} />
          )}

          {view.pages > 1 && (
            <nav aria-label="Pages" className="flex items-center justify-between" data-testid="products-pager">
              {view.page > 1 ? (
                <Link href={listHref(params, { page: view.page - 1 })} className={chipClass(false)}>
                  <ChevronLeft className="size-4" aria-hidden="true" />
                  Back
                </Link>
              ) : (
                <span />
              )}
              <span className="font-body text-xs text-charcoal-soft">
                Page {view.page} of {view.pages} · {matching.length} Products
              </span>
              {view.page < view.pages ? (
                <Link href={listHref(params, { page: view.page + 1 })} className={chipClass(false)}>
                  Next
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Link>
              ) : (
                <span />
              )}
            </nav>
          )}
        </>
      )}
    </div>
  )
}
