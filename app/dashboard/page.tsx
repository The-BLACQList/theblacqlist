import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getOwnerSession } from '@/lib/dashboard/guard'
import { isFeatureEnabled } from '@/lib/env'
import { aiQuota, canAccess } from '@/lib/stripe/features'
import { buildEntityUrl } from '@/lib/listings/url'
import { GetListedEmptyState } from '@/components/dashboard/GetListedEmptyState'
import { PostJobCard } from '@/components/dashboard/PostJobCard'
import { jobQuotaFor } from '@/lib/stripe/jobPostings'
import { postJobQuotaLine } from '@/lib/listings/jobEntryPoints'
import { loadOpenClaims, openClaimNames, resolvePostingReadiness } from '@/lib/jobs/postingReadiness'
import { FreeMonthNotice } from './FreeMonthNotice'
import { getOwnerPlan } from '@/lib/services/billing/ownerPlan'
import { PAGE_COOKIE, pickPageId } from '@/lib/account/shellNav'
import { ShownPage } from '@/components/account/ShownPage'
import { getUnreadMessageCount } from '@/lib/messaging/loaders'
import { countReceiptsToVerify } from '@/lib/dashboard/receiptsToVerify'
import { getWritingAllowance } from '@/lib/ai/allowance'
import { descriptionDone, needsYouItems, pageChecklist } from '@/lib/dashboard/home'
import { countReviewsForOwner, hasOwnerShared, loadHomeSnapshot } from '@/lib/dashboard/homeData'
import { PageToDoList } from '@/components/account/refresh/PageToDoList'
import { loadFinishData } from '@/lib/listings/finishData'
import { checklistForPage, pageToDos } from '@/lib/listings/pageToDos'
import { SharePageCard } from '@/components/dashboard/home/SharePageCard'
import { shareCardCookieName, showShareCard } from '@/lib/dashboard/shareCard'
import { QuickActions } from '@/components/dashboard/home/QuickActions'
import { ExplainNumbers } from './pages/[entityId]/analytics/_components/ExplainNumbers'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { PAGE } from '@/components/signed-in/member/look'
import {
  OwnerFinish,
  OwnerHomeHeader,
  OwnerLockedSnapshot,
  OwnerNeedsYou,
  OwnerOtherPages,
  OwnerPlanStrip,
  OwnerSnapshot,
  OwnerWriteWithAi,
} from '@/components/signed-in/owner/OwnerHome'

// Business Home (ticket 253). The founder, 2026-11-21: "The home page feels
// useless since I'm switching between pages in the left panel. Make it more
// useful to a business owner at first glance." Home is now about the one page
// picked in the menu (same choice as the rail: cookie, else newest) and
// answers what needs me, how am I doing, and what to do next.
export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ share?: string; from?: string }>
}) {
  const owner = await getOwnerSession()
  if (!owner) redirect('/sign-in?next=/dashboard')
  // Ticket 359: Share Your Page in owner emails links to /dashboard?share=<id>.
  const { share: shareParam, from } = await searchParams
  const supabase = await createClient()

  // Newest first, the same order the menu's page switcher uses.
  const [{ data: listings }, jar] = await Promise.all([
    supabase
      .from('listings')
      .select(
        `
      id, name, slug, status, entity_type, tier, trust_tier, tagline, meta_title, cover_image_path,
      last_edited_by_owner_at, published_at,
      cities(slug, name),
      categories!listings_category_id_fkey(name),
      listing_details_business(description, phone, website_url, cta_type)
    `
      )
      .eq('owner_user_id', owner.user.id)
      .is('deleted_at', null)
      .order('created_at', { ascending: false }),
    cookies(),
  ])

  // Tickets 154 and 156: the Post a job card shows the owner's step until a
  // business page is live. Claims and the quota are read only when the card can
  // show; a failed quota read drops the count, not the card.
  // Ticket 374: someone with no page yet may have a claim being checked, so
  // the empty state reads claims too.
  const postingOn = isFeatureEnabled('jobsOpen') && isFeatureEnabled('postingSubmissions')
  const noPages = !listings || listings.length === 0
  const openClaims =
    postingOn || noPages ? await loadOpenClaims(supabase, owner.user.id) : []
  const postingReadiness = postingOn ? resolvePostingReadiness(listings ?? [], openClaims) : null
  const quotaRead =
    postingReadiness?.state === 'live' ? await jobQuotaFor(supabase, owner.user.id) : null
  const postJobLine = postJobQuotaLine(quotaRead?.ok ? quotaRead.value : null)

  if (noPages) {
    return (
      <div className={PAGE} data-testid="business-home-empty">
        <PageHeader eyebrow="Your Business" title="My Business" />
        <FreeMonthNotice />
        <PostJobCard readiness={postingReadiness} quotaLine={postJobLine} />
        <GetListedEmptyState
          claimsInReview={openClaimNames(openClaims)}
          forPlan={from === 'upgrade'}
        />
      </div>
    )
  }

  // A Share Your Page link names its page; otherwise the menu's choice.
  const sharePage = listings.find((l) => l.id === shareParam)
  const pageId =
    sharePage?.id ??
    pickPageId(
      '/dashboard',
      listings.map((l) => ({ id: l.id, name: l.name, tier: l.tier })),
      jar.get(PAGE_COOKIE)?.value
    ) ?? listings[0]!.id
  const listing = listings.find((l) => l.id === pageId) ?? listings[0]!
  const others = listings.length - 1

  const details = listing.listing_details_business as {
    description: string | null
    phone: string | null
    website_url: string | null
    cta_type: string | null
  } | null
  const city = listing.cities as { slug: string; name: string } | null
  const category = listing.categories as { name: string } | null
  const publicUrl = buildEntityUrl(listing.entity_type, city?.slug, listing.slug)

  const hasNumbers = canAccess(listing.tier, 'analytics')
  const messagingOn = isFeatureEnabled('messaging')
  const receiptsOn = isFeatureEnabled('ownerReceiptReview')
  const quota = aiQuota(listing.tier)
  const showAi =
    isFeatureEnabled('aiBeta') &&
    canAccess(listing.tier, 'ai_suggestions') &&
    (quota === null || quota > 0)

  // Founder 12-19: with the round 3 refresh on, Home lists everything left on
  // the page (the editor's plan-aware Page Strength list), each item a link to
  // where it is filled in. Events and jobs load null and keep the old card.
  const refresh = isFeatureEnabled('accountRefresh')

  const canReply = canAccess(listing.tier, 'review_response')

  // Ticket 237: the owner's plan. Free pages read no analytics at all.
  const [ownerPlan, snapshot, reviewsToAnswer, messagesUnread, receiptsToVerify, allowance, finish] =
    await Promise.all([
      getOwnerPlan(supabase, owner.user.id, listings),
      hasNumbers ? loadHomeSnapshot(supabase, listing.id) : Promise.resolve(null),
      listing.status === 'published'
        ? countReviewsForOwner(supabase, listing.id, canReply)
        : Promise.resolve(0),
      messagingOn ? getUnreadMessageCount(supabase) : Promise.resolve(undefined),
      receiptsOn ? countReceiptsToVerify(owner.user.id, [listing.id]) : Promise.resolve(undefined),
      hasNumbers ? getWritingAllowance(listing.id, listing.tier) : Promise.resolve(null),
      refresh ? loadFinishData(supabase, listing.id, owner.user.id) : Promise.resolve(null),
    ])

  const needs = needsYouItems({
    pageId: listing.id,
    messagesUnread,
    receiptsToVerify,
    reviewsToAnswer,
    publicUrl,
    status: listing.status,
    canReply,
  })
  const checklist = pageChecklist({
    cover: !!listing.cover_image_path,
    tagline: !!listing.tagline,
    description: descriptionDone(details?.description),
    contact: !!details?.phone || !!details?.website_url,
    cta: !!details?.cta_type,
  })

  const todos = finish
    ? pageToDos(checklistForPage(finish, isFeatureEnabled('orderWhereSold')).items, listing.id)
    : null

  // Ticket 359: once the page is complete and live, invite the owner to share
  // it. The card goes after a share from the dashboard or a Not Now.
  const live = listing.status === 'published'
  const cookieName = shareCardCookieName(listing.id)
  const closed = !!cookieName && jar.get(cookieName)?.value === '1'
  const checklistDone = checklist.every((i) => i.done)
  const shared =
    live && checklistDone && !closed
      ? await hasOwnerShared(listing.id)
      : false
  const shareProps = live
    ? {
        listingId: listing.id,
        listingName: listing.name,
        listingSlug: listing.slug,
        publicPath: publicUrl,
        categoryName: category?.name ?? null,
        cityName: city?.name ?? null,
      }
    : null

  return (
    <div className={PAGE} data-testid="business-home" data-page-id={listing.id}>
      <ShownPage id={listing.id} newest={listing.id === listings[0]!.id} />
      <OwnerHomeHeader
        pageId={listing.id}
        name={listing.name}
        status={listing.status}
        tier={listing.tier}
        publicUrl={publicUrl}
      />

      {/* Founder 12-21: Quick Actions near the top. */}
      <QuickActions
        pageId={listing.id}
        posts={isFeatureEnabled('happeningNow')}
        shop={isFeatureEnabled('marketplaceOpen')}
        share={shareProps && { ...shareProps, autoOpen: sharePage?.id === listing.id }}
      />

      <FreeMonthNotice />

      <OwnerNeedsYou items={needs} />

      {snapshot ? (
        <OwnerSnapshot
          snapshot={snapshot}
          insightsHref={`/dashboard/pages/${listing.id}/analytics`}
        />
      ) : (
        <OwnerLockedSnapshot />
      )}

      {allowance?.state === 'ready' && (
        <ExplainNumbers listingId={listing.id} allowance={allowance} />
      )}

      {todos ? (
        <PageToDoList
          id="whats-left"
          title="What's Left on Your Page"
          pageName={listing.name}
          todos={todos}
          show={3}
          plusLabel
        />
      ) : (
        <OwnerFinish pageId={listing.id} items={checklist} />
      )}

      {shareProps && showShareCard({ checklistDone, status: listing.status, shared, closed }) && (
        <SharePageCard {...shareProps} />
      )}

      {showAi && (
        <OwnerWriteWithAi listingId={listing.id} listingName={listing.name} quota={quota} />
      )}

      <PostJobCard readiness={postingReadiness} quotaLine={postJobLine} />

      {ownerPlan && <OwnerPlanStrip plan={ownerPlan} />}

      {others > 0 && <OwnerOtherPages others={others} />}
    </div>
  )
}
