import type { Metadata } from 'next'

import { requireOwner } from '@/lib/dashboard/guard'
import { createClient } from '@/lib/supabase/server'
import { AllowanceLine, CatalogEditorFrame, NoPagesYet } from '@/components/signed-in/owner/CatalogEditorFrame'
import { ServiceEditor } from '@/components/signed-in/owner/ServiceEditor'
import { createServiceAction } from '@/lib/actions/marketplace/createService'
import { growthIsOpen, marketplaceAllowances } from '@/lib/marketplace/entitlements'

export const metadata: Metadata = { title: 'New Service | Dashboard' }

export default async function NewServicePage() {
  const owner = await requireOwner()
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
  const growthOpen = allowances.some((a) => !a.tierIncludesStorefront)
    ? await growthIsOpen()
    : false

  // Services draw on the same allowance as products — one combined counter.
  const eligibleIds = new Set(allowances.filter((a) => a.canAddMore).map((a) => a.listingId))
  const eligible = owned
    .filter((l) => eligibleIds.has(l.id))
    .map((l) => ({ id: l.id, name: l.name }))

  return (
    <CatalogEditorFrame kind="service">
      {owned.length === 0 ? (
        <NoPagesYet kind="service" />
      ) : (
        <>
          <AllowanceLine allowances={allowances} names={names} kind="service" growthOpen={growthOpen} />
          {eligible.length > 0 && (
            <ServiceEditor action={createServiceAction} listings={eligible} submitLabel="Create Service" />
          )}
        </>
      )}
    </CatalogEditorFrame>
  )
}
