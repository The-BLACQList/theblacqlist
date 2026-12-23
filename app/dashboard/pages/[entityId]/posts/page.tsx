import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { requireOwner } from '@/lib/dashboard/guard'
import { isFeatureEnabled } from '@/lib/env'
import { offerGrowthTo, offerPremiumTo } from '@/lib/marketplace/entitlements'
import { upgradeTarget } from '@/lib/stripe/planChecks'
import { toOwnerPosts } from '@/lib/listings/happeningNow'
import { PostsManager } from '@/components/dashboard/PostsManager'
import { toCreativeNear } from '@/components/dashboard/FindACreative'
import { itemHelp } from '@/lib/ai/itemHelpServer'
import { ToolNote, ToolPage } from '@/components/signed-in/owner/ToolPage'

// Happening now posts for one page (owner-experience round 2, part F).
// Business pages only: jobs and events are dated posts already.

interface Props {
  params: Promise<{ entityId: string }>
}

export default async function PostsPage({ params }: Props) {
  if (!isFeatureEnabled('happeningNow')) notFound()
  const { entityId } = await params
  const owner = await requireOwner()
  const supabase = await createClient()

  const { data: listing } = await supabase
    .from('listings')
    .select(
      `id, name, entity_type, tier, status,
       cities!listings_city_id_fkey(slug),
       listing_details_business(lat, lng)`
    )
    .eq('id', entityId)
    .eq('owner_user_id', owner.user.id)
    .is('deleted_at', null)
    .maybeSingle()
  if (!listing) notFound()
  // Ticket 423: the ToolPage frame.
  const tool = {
    page: listing,
    tool: 'posts',
    title: 'Happening Now',
    sub: 'Short posts at the top of your page and on your city page.',
  }
  if (listing.entity_type === 'job' || listing.entity_type === 'event') {
    return (
      <ToolPage {...tool}>
        <ToolNote>
          Happening now posts are for business pages. A {listing.entity_type} already shows its
          own dates.
        </ToolNote>
      </ToolPage>
    )
  }

  const [{ data: rows }, growthOpen, premiumOpen, aiHelp] = await Promise.all([
    supabase
      .from('listing_posts')
      .select(
        'id, headline, body, image_path, button_label, button_url, starts_at, ends_at, status, created_at'
      )
      .eq('listing_id', listing.id)
      .order('created_at', { ascending: false }),
    offerGrowthTo(listing.tier),
    offerPremiumTo(listing.tier),
    itemHelp(listing.tier, 'happening_now_post'),
  ])

  // Keeps the Find a Creative line local (ticket 312). One-to-one embeds can
  // come back as an object or a one-row array.
  const one = <T,>(v: unknown): T | null =>
    (Array.isArray(v) ? (v[0] ?? null) : (v ?? null)) as T | null
  const pin = one<{ lat: unknown; lng: unknown }>(listing.listing_details_business)
  const creativeArea = {
    citySlug: one<{ slug: string }>(listing.cities)?.slug ?? null,
    near: toCreativeNear(pin?.lat, pin?.lng),
  }

  const manager = (
    <PostsManager
      listingId={listing.id}
      initial={toOwnerPosts(rows)}
      tier={listing.tier}
      upgradeTo={upgradeTarget(listing.tier, growthOpen, premiumOpen)}
      initialNow={new Date().toISOString()}
      aiHelp={aiHelp}
      creativeArea={creativeArea}
    />
  )
  return (
    <ToolPage {...tool} hidden="Posts">
      {manager}
    </ToolPage>
  )
}
