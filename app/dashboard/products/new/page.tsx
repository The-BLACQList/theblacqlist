import type { Metadata } from 'next'
import { redirect } from 'next/navigation'

import { requireOwner } from '@/lib/dashboard/guard'
import { createClient } from '@/lib/supabase/server'
import { sellingOpen } from '@/lib/marketplace/sellerAccess'
import { ProductPageHeader } from '@/components/signed-in/shop/ProductPageHeader'
import { PAGE } from '@/components/signed-in/member/look'
import { AllowanceLine, NoPagesYet } from '@/components/signed-in/owner/CatalogEditorFrame'
import { ProductEditor } from '@/components/marketplace/editor/ProductEditor'
import { ProductPhotos } from '@/components/marketplace/editor/ProductPhotos'
import { ProductFilesPanel } from '@/components/marketplace/editor/ProductFilesPanel'
import { createProductAction } from '@/lib/actions/marketplace/createProduct'
import { updateProductAction } from '@/lib/actions/marketplace/updateProduct'
import { growthIsOpen, marketplaceAllowances } from '@/lib/marketplace/entitlements'
import { STAGE_LABELS } from '@/lib/marketplace/productReview'
import { loadProductWorkspace } from '@/lib/marketplace/productWorkspace'

export const metadata: Metadata = { title: 'New Product | Dashboard' }

interface Props {
  searchParams: Promise<{ listing?: string; draft?: string }>
}

/** The kit's page column, wide enough for the checklist rail. */
const PAGE_WIDE = `${PAGE} lg:max-w-[1120px]`

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Redesign B (2026-12-15): once the seller types a name, the editor saves a
// draft and moves to ?draft=<id> on this same page. The tree below keeps the
// same shape either way (header, notice, editor), so the editor keeps what
// the seller typed and photos open in place.
export default async function NewProductPage({ searchParams }: Props) {
  // Ticket 222: the editor writes the cart catalog, so it waits for the cart.
  if (!sellingOpen()) redirect('/dashboard/products')

  const owner = await requireOwner()
  const { listing: wanted, draft } = await searchParams
  const supabase = await createClient()
  const header = (stageLabel?: string, stage?: string) => (
    <ProductPageHeader title="Add Product" stage={stage} stageLabel={stageLabel} />
  )

  if (draft) {
    const ws = UUID_RE.test(draft)
      ? await loadProductWorkspace(supabase, draft, owner.user.id)
      : null
    if (!ws) redirect('/dashboard/products/new')
    const { product, kind, stage } = ws
    return (
      <div className={PAGE_WIDE}>
        {header(STAGE_LABELS[stage], stage)}
        {/* Holds the notice's place, so the editor below stays mounted after the first save. */}
        {null}
        <ProductEditor
          action={updateProductAction}
          listings={[ws.listing]}
          product={product}
          options={ws.options}
          variants={ws.variants}
          shippingProfiles={ws.shippingProfiles}
          photos={ws.photos}
          photoVariants={ws.photoVariants}
          files={ws.files}
          shopReturnDays={ws.shopReturnDays}
          autosave
          photosSlot={
            <>
              <ProductPhotos
                productId={product.id}
                productKind={kind}
                photos={ws.photos}
                variants={ws.photoVariants}
                creativeArea={ws.creativeArea}
                hideTitle
              />
              {kind === 'digital' && <ProductFilesPanel productId={product.id} files={ws.files} />}
            </>
          }
        />
      </div>
    )
  }

  // `tier` rides along because the marketplace allowance is per listing.
  const { data: listings } = await supabase
    .from('listings')
    .select('id, name, tier')
    .eq('owner_user_id', owner.user.id)
    .is('deleted_at', null)
    .order('name', { ascending: true })

  const owned = listings ?? []
  const allowances = await marketplaceAllowances(owned.map((l) => ({ id: l.id, tier: l.tier })))
  const names = Object.fromEntries(owned.map((l) => [l.id, l.name]))
  // Read only when some page has no storefront, the one case the notice
  // points at a plan.
  const growthOpen = allowances.some((a) => !a.tierIncludesStorefront)
    ? await growthIsOpen()
    : false

  // Only listings with room are offered in the selector — the same check the
  // server action runs, surfaced before the form instead of after it.
  const eligibleIds = new Set(allowances.filter((a) => a.canAddMore).map((a) => a.listingId))
  const eligible = owned
    .filter((l) => eligibleIds.has(l.id))
    .map((l) => ({ id: l.id, name: l.name }))

  const { data: profiles } =
    eligible.length > 0
      ? await supabase
          .from('shipping_profiles')
          .select('id, listing_id, name, base_cents')
          .in(
            'listing_id',
            eligible.map((l) => l.id)
          )
          .order('is_default', { ascending: false })
          .order('name', { ascending: true })
      : { data: [] }

  return (
    <div className={PAGE_WIDE}>
      {header()}
      {owned.length === 0 ? (
        <NoPagesYet kind="product" />
      ) : (
        <AllowanceLine
          allowances={allowances}
          names={names}
          kind="product"
          growthOpen={growthOpen}
        />
      )}
      {eligible.length > 0 ? (
        <ProductEditor
          action={createProductAction}
          listings={eligible}
          defaultListingId={eligible.some((l) => l.id === wanted) ? wanted : undefined}
          options={[]}
          variants={[]}
          shippingProfiles={profiles ?? []}
          autosave
        />
      ) : null}
    </div>
  )
}
