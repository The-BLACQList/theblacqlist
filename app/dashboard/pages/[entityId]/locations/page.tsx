import { notFound } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { requireOwner } from '@/lib/dashboard/guard'
import { locationLimit } from '@/lib/stripe/features'
import { premiumIsOpen } from '@/lib/marketplace/entitlements'
import {
  LOCATION_LINK_COLUMNS,
  coversLocations,
  linkedSlots,
  toLocationLinkRows,
} from '@/lib/listings/locations'
import {
  LocationsManager,
  type LinkCandidate,
  type OwnerLocation,
} from '@/components/dashboard/LocationsManager'
import { PlanLimitNote } from '@/components/dashboard/PlanLimitNote'
import { highestTier } from '@/lib/services/billing/ownerPlan'
import { UnlinkSelfButton } from '@/components/dashboard/UnlinkSelfButton'
import { ToolNote, ToolPage } from '@/components/signed-in/owner/ToolPage'
import { TEXT_LINK } from '@/components/signed-in/member/look'

// Multi-location accounts (ticket 110). On the main page of a group: its
// linked locations, linking another, and numbers per location and in total.
// On a linked location: which page it is linked to, and a way out. Since
// ticket 238 links are display only (Also At); the plan is the owner's.

export const dynamic = 'force-dynamic'

interface Props {
  params: Promise<{ entityId: string }>
}

interface PageRow {
  id: string
  name: string
  status: string | null
  entity_type: string
  tier: string | null
  view_count: number | null
  save_count: number | null
  review_count: number | null
  cities: { name: string } | null
}

function toOwnerLocation(p: PageRow): OwnerLocation {
  return {
    id: p.id,
    name: p.name,
    cityName: p.cities?.name ?? '',
    published: p.status === 'published',
    views: p.view_count ?? 0,
    saves: p.save_count ?? 0,
    reviews: p.review_count ?? 0,
  }
}

const isBusiness = (p: { entity_type: string }) =>
  p.entity_type !== 'job' && p.entity_type !== 'event'

export default async function LocationsPage({ params }: Props) {
  const { entityId } = await params
  const owner = await requireOwner()
  const supabase = await createClient()

  const { data: pageData, error: pagesError } = await supabase
    .from('listings')
    .select(
      'id, name, status, entity_type, tier, view_count, save_count, review_count, cities(name)'
    )
    .eq('owner_user_id', owner.user.id)
    .is('deleted_at', null)
    .order('created_at', { ascending: true })
  const pages = (pageData ?? []) as unknown as PageRow[]
  const self = pages.find((p) => p.id === entityId)
  if (!self) notFound()
  // Ticket 423: the ToolPage frame.
  const tool = {
    page: self,
    tool: 'locations',
    title: 'Locations',
    sub: 'Link the pages of one business. Linked pages show each other under Also At.',
  }

  if (!isBusiness(self)) {
    return (
      <ToolPage {...tool}>
        <ToolNote>
          Locations are for business pages. A {self.entity_type} page can&rsquo;t be linked.
        </ToolNote>
      </ToolPage>
    )
  }

  const linksRead = await supabase
    .from('listing_location_links')
    .select(LOCATION_LINK_COLUMNS)
    .eq('owner_user_id', owner.user.id)
  if (pagesError || linksRead.error) {
    return (
      <ToolPage {...tool}>
        <ToolNote problem>
          We couldn&rsquo;t load your locations right now. Try again in a moment.
        </ToolNote>
      </ToolPage>
    )
  }
  const links = toLocationLinkRows(linksRead.data)
  const byId = new Map(pages.map((p) => [p.id, p]))

  // A linked location: say which page it is linked to.
  const asLocation = links.find((l) => l.location_listing_id === self.id)
  if (asLocation) {
    const primary = byId.get(asLocation.primary_listing_id)
    return (
      <ToolPage {...tool}>
        <section
          aria-labelledby="linked-to"
          className="grid gap-3 rounded-2xl border border-[#E7E6EB] bg-white p-5 md:p-6"
        >
          <h2
            id="linked-to"
            className="font-headline text-[20px] font-medium leading-[1.25] text-ink"
          >
            Linked Location
          </h2>
          <p className="font-body text-base text-ink">
            This page is a linked location of{' '}
            {primary ? (
              <Link href={`/dashboard/pages/${primary.id}/locations`} className={TEXT_LINK}>
                {primary.name}
              </Link>
            ) : (
              'another of your pages'
            )}
            . Unlink it to take it out of the group.
          </p>
          <div>
            <UnlinkSelfButton locationId={self.id} name={self.name} />
          </div>
        </section>
      </ToolPage>
    )
  }

  // Linking comes with the owner's plan (ticket 238), not this page's.
  const planTier = highestTier(pages)
  const covers = coversLocations(planTier)
  const mine = links.filter((l) => l.primary_listing_id === self.id)
  const linked = mine
    .map((l) => byId.get(l.location_listing_id))
    .filter((p): p is PageRow => Boolean(p))
    .map(toOwnerLocation)

  // Pages that could be linked: the owner's other business pages that aren't
  // in a group already.
  const grouped = new Set(links.flatMap((l) => [l.location_listing_id, l.primary_listing_id]))
  const candidates: LinkCandidate[] = pages
    .filter((p) => p.id !== self.id && isBusiness(p) && !grouped.has(p.id))
    .map((p) => ({ id: p.id, name: p.name, cityName: p.cities?.name ?? '' }))

  const slots = linkedSlots(planTier)
  const total = locationLimit('premium') ?? 3
  const premiumOpen = covers ? false : await premiumIsOpen()

  return (
    <ToolPage {...tool}>
      {!covers && (
        <PlanLimitNote upgradeTo={premiumOpen ? 'Premium' : null}>
          Premium links up to {total} locations of one business: this page and {total - 1} more.
        </PlanLimitNote>
      )}
      {(covers || linked.length > 0) && (
        <LocationsManager
          primary={toOwnerLocation(self)}
          linked={linked}
          candidates={candidates}
          covers={covers}
          slotsLeft={covers ? Math.max(0, slots - linked.length) : 0}
          total={covers ? slots + 1 : total}
        />
      )}
    </ToolPage>
  )
}
