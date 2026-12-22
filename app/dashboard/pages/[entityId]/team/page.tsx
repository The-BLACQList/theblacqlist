import { notFound } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { requireOwner } from '@/lib/dashboard/guard'
import { teamOffers } from '@/lib/marketplace/entitlements'
import { teamUpgradeTarget } from '@/lib/stripe/planChecks'
import { teamMemberLimit } from '@/lib/stripe/features'
import { TEAM_COLUMNS, toOwnerTeam } from '@/lib/listings/team'
import { TeamManager } from '@/components/dashboard/TeamManager'
import { isFeatureEnabled } from '@/lib/env'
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
  // Ticket 423: the ToolPage frame while the refresh is on; today's markup otherwise.
  const fresh = isFeatureEnabled('signedInRefresh')
  const tool = {
    page: listing,
    tool: 'team',
    title: 'Team',
    sub: 'The people behind your business. Your page shows them in the order you set here.',
  }
  if (listing.entity_type === 'job' || listing.entity_type === 'event') {
    if (fresh)
      return (
        <ToolPage {...tool}>
          <ToolNote>
            Team members are for business pages. A {listing.entity_type} page doesn&rsquo;t show a team.
          </ToolNote>
        </ToolPage>
      )
    return (
      <div className="max-w-2xl space-y-4">
        <div>
          <h1 className="font-headline text-2xl text-brand-black">Team</h1>
          <p className="font-body text-sm text-charcoal-soft mt-0.5">{listing.name}</p>
        </div>
        <p className="rounded-xl border border-charcoal/10 bg-white px-5 py-4 font-body text-sm text-charcoal">
          Team members are for business pages. A {listing.entity_type} page doesn&rsquo;t show a
          team.
        </p>
      </div>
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
  if (fresh)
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

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="font-headline text-2xl text-brand-black">Team</h1>
        <p className="font-body text-sm text-charcoal-soft mt-0.5">{listing.name}</p>
        {listing.status !== 'published' && (
          <p className="mt-2 rounded-lg bg-pale-lavender px-3 py-2 font-body text-xs text-charcoal">
            Your page isn&rsquo;t published yet, so your team won&rsquo;t show until it is.{' '}
            <Link
              href={`/dashboard/pages/${listing.id}/edit`}
              className="font-semibold underline underline-offset-2"
            >
              Finish your page
            </Link>
          </p>
        )}
      </div>
      {error ? (
        <p className="rounded-xl border border-charcoal/10 bg-white px-5 py-4 font-body text-sm text-charcoal">
          We couldn&rsquo;t load your team right now. Please try again in a moment.
        </p>
      ) : (
        manager
      )}
    </div>
  )
}
