import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'

import { requireOwner } from '@/lib/dashboard/guard'
import { createClient } from '@/lib/supabase/server'
import { sellingOpen } from '@/lib/marketplace/sellerAccess'
import { ProductEditor } from '@/components/marketplace/editor/ProductEditor'
import { NoListingsNotice } from '@/components/dashboard/NoListingsNotice'
import { AllowanceNotice } from '@/components/marketplace/AllowanceNotice'
import { createProductAction } from '@/lib/actions/marketplace/createProduct'
import { growthIsOpen, marketplaceAllowances } from '@/lib/marketplace/entitlements'

export const metadata: Metadata = { title: 'New Product | Dashboard' }

interface Props {
  searchParams: Promise<{ listing?: string }>
}

export default async function NewProductPage({ searchParams }: Props) {
  // Ticket 222: the editor writes the cart catalog, so it waits for the cart.
  if (!sellingOpen()) redirect('/dashboard/products')

  const owner = await requireOwner()
  const { listing: wanted } = await searchParams
  const supabase = await createClient()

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
  const growthOpen = allowances.some((a) => !a.tierIncludesStorefront) ? await growthIsOpen() : false

  // Only listings with room are offered in the selector — the same check the
  // server action runs, surfaced before the form instead of after it.
  const eligibleIds = new Set(allowances.filter((a) => a.canAddMore).map((a) => a.listingId))
  const eligible = owned.filter((l) => eligibleIds.has(l.id)).map((l) => ({ id: l.id, name: l.name }))

  const { data: profiles } =
    eligible.length > 0
      ? await supabase
          .from('shipping_profiles')
          .select('id, listing_id, name, base_cents')
          .in(
            'listing_id',
            eligible.map((l) => l.id)
          )
          .order('name', { ascending: true })
      : { data: [] }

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
        <h1 className="font-headline text-2xl text-brand-black">Add Product</h1>
        <p className="font-body text-sm text-charcoal-soft mt-0.5">
          Start with the basics. You add photos on the next step, then send it for review.
        </p>
      </div>

      {owned.length === 0 ? (
        <NoListingsNotice kind="product" />
      ) : (
        <>
          <AllowanceNotice allowances={allowances} names={names} kind="product" growthOpen={growthOpen} />
          {eligible.length > 0 && (
            <div className="rounded-xl border border-charcoal/10 bg-white p-6">
              <ProductEditor
                action={createProductAction}
                listings={eligible}
                defaultListingId={eligible.some((l) => l.id === wanted) ? wanted : undefined}
                options={[]}
                variants={[]}
                shippingProfiles={profiles ?? []}
              />
            </div>
          )}
        </>
      )}
    </div>
  )
}
