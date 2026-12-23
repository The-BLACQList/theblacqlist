import type { Metadata } from 'next'

import { requireOwner } from '@/lib/dashboard/guard'
import { isFeatureEnabled } from '@/lib/env'
import { sellingOpen } from '@/lib/marketplace/sellerAccess'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { HiddenContentNotice } from '@/components/dashboard/HiddenContentNotice'
import { sellsPublicly } from '@/lib/marketplace/visibility'
import { growthIsOpen } from '@/lib/marketplace/entitlements'
import { STOREFRONT_HIDDEN_FOOTNOTE } from '@/lib/stripe/downgrade'
import { STAGE_LABELS, productStage } from '@/lib/marketplace/productReview'
import { openProofRequests } from '@/lib/marketplace/proofPhotos'
import { formatNoticeDate } from '@/lib/marketplace/moderation'
import { formatCartCents } from '@/lib/marketplace/cart/build'
import {
  inTab,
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
import { type ManagedRow } from '@/components/marketplace/sell/ProductsManager'
import { ProductsView } from '@/components/signed-in/shop/ProductsView'

export const metadata: Metadata = { title: 'Products | Dashboard' }
export const dynamic = 'force-dynamic'

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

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
}
