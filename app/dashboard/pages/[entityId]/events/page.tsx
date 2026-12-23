import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'

import { createClient } from '@/lib/supabase/server'
import { requireOwner } from '@/lib/dashboard/guard'
import { isFeatureEnabled } from '@/lib/env'
import { canAccess, eventLimit } from '@/lib/stripe/features'
import { eventQuotaFor } from '@/lib/stripe/jobPostings'
import { getPlanAvailability, isPlanPurchasable } from '@/lib/stripe/availability'
import { buildEntityUrl } from '@/lib/listings/url'
import {
  eventAllowanceLine,
  splitOwnerEvents,
  type OwnerEventRow,
} from '@/lib/events/ownerEvents'
import { EventsTool } from '@/components/signed-in/owner/EventsTool'

export const metadata: Metadata = { title: 'Events | Dashboard' }

// Flags are read per request (see lib/env.ts), so this must not prerender.
export const dynamic = 'force-dynamic'

interface Props {
  params: Promise<{ entityId: string }>
}

// Ticket 106. A business page's Events tab: the events this page hosts, with
// New, Edit, View and Unpublish. Creating reuses /add-event's form and actions;
// editing is the event's own editor. Every limit shown here is checked again
// in createListing and submitListingForReview.
export default async function PageEventsPage({ params }: Props) {
  const { entityId } = await params
  const owner = await requireOwner()
  const supabase = await createClient()

  const { data: listing } = await supabase
    .from('listings')
    .select('id, name, entity_type, status')
    .eq('id', entityId)
    .eq('owner_user_id', owner.user.id)
    .is('deleted_at', null)
    .maybeSingle()

  if (!listing) notFound()
  // An event or a job cannot host events; its own editor is the right place.
  if (listing.entity_type === 'event' || listing.entity_type === 'job') {
    redirect(`/dashboard/pages/${listing.id}/edit`)
  }

  const paidPostings = isFeatureEnabled('paidPostings')
  const submissionsOpen = isFeatureEnabled('postingSubmissions')

  const [quota, availability, detailsRead] = await Promise.all([
    paidPostings ? eventQuotaFor(supabase, owner.user.id) : Promise.resolve(null),
    getPlanAvailability(supabase),
    supabase
      .from('listing_details_event')
      .select('listing_id, starts_at, ends_at, timezone')
      .eq('organizer_listing_id', listing.id)
      .limit(200),
  ])

  // Other owners' published events can name this page as host, and the read
  // policy lets anyone see published rows. Only this owner's events belong here.
  const details = detailsRead.data ?? []
  let eventsError = !!detailsRead.error
  let rows: OwnerEventRow[] = []
  if (!eventsError && details.length > 0) {
    const { data: events, error } = await supabase
      .from('listings')
      .select('id, name, slug, status, entity_type, cities(slug)')
      .in(
        'id',
        details.map((d) => d.listing_id)
      )
      .eq('owner_user_id', owner.user.id)
      .eq('entity_type', 'event')
      .is('deleted_at', null)
    eventsError = !!error
    const timeById = new Map(details.map((d) => [d.listing_id, d]))
    rows = (events ?? []).map((e) => {
      const t = timeById.get(e.id)
      return {
        id: e.id,
        name: e.name,
        status: e.status,
        startsAt: t?.starts_at ?? null,
        endsAt: t?.ends_at ?? null,
        timezone: t?.timezone ?? null,
        publicUrl: buildEntityUrl(
          e.entity_type,
          (e.cities as { slug: string } | null)?.slug,
          e.slug
        ),
      }
    })
  }

  const { upcoming, past } = splitOwnerEvents(rows)

  // Gate state. With paid postings off nothing is gated, matching the actions.
  const planHasEvents =
    !paidPostings || (quota?.ok === true && canAccess(quota.value.tier, 'events'))
  const quotaFailed = paidPostings && quota?.ok === false
  const atLimit = quota?.ok === true && quota.value.atLimit
  const canStart = submissionsOpen && planHasEvents && !quotaFailed
  const growthForSale =
    isPlanPurchasable(availability, 'growth', 'monthly') ||
    isPlanPurchasable(availability, 'growth', 'annual')

  const locked = paidPostings && !quotaFailed && !planHasEvents
  return (
    <EventsTool
      page={listing}
      allowance={
        quota?.ok === true && planHasEvents
          ? eventAllowanceLine(quota.value.limit, quota.value.used)
          : null
      }
      canStart={canStart}
      lockedLine={
        locked
          ? `Events come with the Growth Plan. Post up to ${eventLimit('growth')} at a time, and each one shows on this page and on Events.${growthForSale ? '' : ' Growth isn\u2019t for sale yet.'}`
          : null
      }
      growthHref={locked && growthForSale ? `/dashboard/upgrade?page=${entityId}` : null}
      quotaFailed={quotaFailed}
      atLimit={atLimit && planHasEvents}
      failed={eventsError}
      upcoming={upcoming}
      past={past}
    />
  )
}
