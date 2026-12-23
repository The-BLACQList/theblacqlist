import type { Metadata } from 'next'

import { requireOwner } from '@/lib/dashboard/guard'
import { createClient } from '@/lib/supabase/server'
import { sellsPublicly } from '@/lib/marketplace/visibility'
import { growthIsOpen } from '@/lib/marketplace/entitlements'
import { STOREFRONT_HIDDEN_FOOTNOTE } from '@/lib/stripe/downgrade'
import { CatalogListView } from '@/components/signed-in/owner/CatalogListView'
import { DELIVERY_WORDS, listPrice } from '@/components/signed-in/owner/catalogWords'

export const metadata: Metadata = { title: 'Services | Dashboard' }

interface Props {
  searchParams: Promise<{ created?: string }>
}

export default async function DashboardServicesPage({ searchParams }: Props) {
  const owner = await requireOwner()
  const supabase = await createClient()
  const { created } = await searchParams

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
          .from('marketplace_services')
          .select(
            'id, name, global_slug, status, starting_price_cents, price_display_text, delivery_mode, listing_id'
          )
          .in('listing_id', listingIds)
          .order('created_at', { ascending: false })
      : { data: [] }

  const services = (rows ?? []).map((s) => ({
    ...s,
    listing_name: listingNameById[s.listing_id] ?? '—',
    hidden: s.status === 'active' && hiddenListingIds.has(s.listing_id),
  }))

  const hiddenCount = services.filter((x) => x.hidden).length
  // Hidden items sit on pages below Growth, so Growth shows them again (ticket 143).
  const offerGrowth = hiddenCount > 0 && (await growthIsOpen())

  // Ticket 425 (Signed-In Refresh): the List template. Off, the page below is unchanged.
  return (
    <CatalogListView
      kind="service"
      rows={services.map((s) => ({
        id: s.id,
        name: s.name,
        slug: s.global_slug,
        status: s.status,
        listingName: listingNameById[s.listing_id] ?? 'Unknown Page',
        price:
          s.price_display_text ?? (s.starting_price_cents ? `Starting at ${listPrice(s.starting_price_cents)}` : null),
        delivery: DELIVERY_WORDS[s.delivery_mode] ?? null,
        hidden: s.hidden,
      }))}
      created={created}
      hiddenCount={hiddenCount}
      hiddenFootnote={STOREFRONT_HIDDEN_FOOTNOTE}
      offerGrowth={offerGrowth}
    />
  )
}
