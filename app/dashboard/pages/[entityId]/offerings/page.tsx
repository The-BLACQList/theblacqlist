import { notFound, redirect } from 'next/navigation'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { requireOwner } from '@/lib/dashboard/guard'
import { OfferingsList } from '@/components/dashboard/OfferingsList'
import { AddOfferingForm } from '@/components/dashboard/AddOfferingForm'
import { ToolPage } from '@/components/signed-in/owner/ToolPage'

interface Props {
  params: Promise<{ entityId: string }>
}

export default async function OfferingsPage({ params }: Props) {
  const { entityId } = await params
  const owner = await requireOwner()
  const supabase = await createClient()

  const { data: listing } = await supabase
    .from('listings')
    .select('id, name, entity_type')
    .eq('id', entityId)
    .eq('owner_user_id', owner.user.id)
    .is('deleted_at', null)
    .maybeSingle()

  if (!listing) notFound()
  // Business-shaped pages edit everything in one finish view (ticket 129);
  // old links land on the matching section there.
  if (listing.entity_type !== 'event' && listing.entity_type !== 'job')
    redirect(`/dashboard/pages/${listing.id}/edit?tab=services#services`)

  // group_label fetched fail-soft (separate query) so a not-yet-migrated column
  // can't break the offerings editor.
  const sb = supabase as unknown as SupabaseClient
  const [{ data: services }, { data: groupRows }] = await Promise.all([
    supabase
      .from('services')
      .select('id, name, description, price_display, is_featured, display_order')
      .eq('listing_id', entityId)
      .order('display_order', { ascending: true }),
    sb.from('services').select('id, group_label').eq('listing_id', entityId),
  ])
  const groupMap = new Map(
    ((groupRows as { id: string; group_label: string | null }[] | null) ?? []).map((r) => [
      r.id,
      r.group_label ?? null,
    ])
  )
  const servicesWithGroups = (services ?? []).map((s) => ({
    ...s,
    group_label: groupMap.get(s.id) ?? null,
  }))

  // Ticket 423: the ToolPage frame.
  return (
    <ToolPage
      page={listing}
      tool="offerings"
      title="Offerings"
      sub="Add what you offer: services, products or classes."
    >
      <section
        aria-labelledby="offerings-list"
        className="grid gap-4 rounded-2xl border border-[#E7E6EB] bg-white p-5 md:p-6"
      >
        <h2
          id="offerings-list"
          className="font-headline text-[20px] font-medium leading-[1.25] text-ink"
        >
          Services &amp; Offerings
        </h2>
        <OfferingsList services={servicesWithGroups} />
      </section>
      <AddOfferingForm listingId={listing.id} />
    </ToolPage>
  )
}
