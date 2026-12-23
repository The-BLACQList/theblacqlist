import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { requireOwner } from '@/lib/dashboard/guard'
import { teamOffers } from '@/lib/marketplace/entitlements'
import { teamUpgradeTarget } from '@/lib/stripe/planChecks'
import { teamMemberLimit } from '@/lib/stripe/features'
import { TEAM_COLUMNS, toOwnerTeam } from '@/lib/listings/team'
import { TeamManager } from '@/components/dashboard/TeamManager'
import { ToolNote, ToolPage } from '@/components/signed-in/owner/ToolPage'

// Team members for one page (ticket 107). Business pages only: a job or an
// event has no team block.

interface Props {
  params: Promise<{ entityId: string }>
}

export default async function TeamPage({ params }: Props) {
  const { entityId } = await params
  const owner = await requireOwner()
  const supabase = await createClient()

  const { data: listing } = await supabase
    .from('listings')
    .select('id, name, entity_type, tier, status')
    .eq('id', entityId)
    .eq('owner_user_id', owner.user.id)
    .is('deleted_at', null)
    .maybeSingle()
  if (!listing) notFound()
  // Ticket 423: the ToolPage frame.
  const tool = {
    page: listing,
    tool: 'team',
    title: 'Team',
    sub: 'The people behind your business. Your page shows them in the order you set here.',
  }
  if (listing.entity_type === 'job' || listing.entity_type === 'event') {
    return (
      <ToolPage {...tool}>
        <ToolNote>
          Team members are for business pages. A {listing.entity_type} page doesn&rsquo;t show a team.
        </ToolNote>
      </ToolPage>
    )
  }

  const [{ data: rows, error }, { growthOpen, premiumOpen }] = await Promise.all([
    supabase
      .from('listing_team_members')
      .select(TEAM_COLUMNS)
      .eq('listing_id', listing.id)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true }),
    teamOffers(listing.tier),
  ])

  const manager = (
    <TeamManager
      listingId={listing.id}
      initial={toOwnerTeam(rows)}
      limit={teamMemberLimit(listing.tier)}
      upgradeTo={teamUpgradeTarget(listing.tier, growthOpen, premiumOpen)}
    />
  )
  return (
    <ToolPage {...tool} hidden="Your team">
      {error ? (
        <ToolNote problem>
          We couldn&rsquo;t load your team right now. Try again in a moment.
        </ToolNote>
      ) : (
        manager
      )}
    </ToolPage>
  )
}
