import type { Metadata } from 'next'

import { requireOwner } from '@/lib/dashboard/guard'
import { createClient } from '@/lib/supabase/server'
import { sellsPublicly } from '@/lib/marketplace/visibility'
import { growthIsOpen } from '@/lib/marketplace/entitlements'
import { STOREFRONT_HIDDEN_FOOTNOTE } from '@/lib/stripe/downgrade'
import { CatalogListView } from '@/components/signed-in/owner/CatalogListView'
import { listPrice } from '@/components/signed-in/owner/catalogWords'

export const metadata: Metadata = { title: 'Products | Dashboard' }

interface Props {
  searchParams: Promise<{ created?: string }>
}

export default async function DashboardProductsPage({ searchParams }: Props) {
  const owner = await requireOwner()
  const supabase = await createClient()
  const { created } = await searchParams

  // Fetch owner's listing IDs
  const { data: listings } = await supabase
    .from('listings')
    .select('id, name, tier')
    .eq('owner_user_id', owner.user.id)
    .is('deleted_at', null)

  const listingIds = (listings ?? []).map((l) => l.id)
  const listingNameById: Record<string, string> = {}
  for (const l of listings ?? []) listingNameById[l.id] = l.name
  // Ticket 105: a page below Growth keeps its items, hidden from the public.
  const hiddenListingIds = new Set(
    (listings ?? []).filter((l) => !sellsPublicly(l.tier)).map((l) => l.id)
  )

  const { data: rows } =
    listingIds.length > 0
      ? await supabase
          .from('marketplace_products')
          .select('id, name, global_slug, status, price_cents, price_display_text, listing_id')
          .in('listing_id', listingIds)
          .order('created_at', { ascending: false })
      : { data: [] }

  const products = (rows ?? []).map((p) => ({
    ...p,
    listing_name: listingNameById[p.listing_id] ?? '—',
    hidden: p.status === 'active' && hiddenListingIds.has(p.listing_id),
  }))

  const hiddenCount = products.filter((x) => x.hidden).length
  // Hidden items sit on pages below Growth, so Growth shows them again (ticket 143).
  const offerGrowth = hiddenCount > 0 && (await growthIsOpen())

  // Ticket 425 (Signed-In Refresh): the List template. Off, the page below is unchanged.
  return (
    <CatalogListView
      kind="product"
      rows={products.map((p) => ({
        id: p.id,
        name: p.name,
        slug: p.global_slug,
        status: p.status,
        listingName: listingNameById[p.listing_id] ?? 'Unknown Page',
        price: p.price_display_text ?? (p.price_cents ? listPrice(p.price_cents) : null),
        hidden: p.hidden,
      }))}
      created={created}
      hiddenCount={hiddenCount}
      hiddenFootnote={STOREFRONT_HIDDEN_FOOTNOTE}
      offerGrowth={offerGrowth}
    />
  )
}
