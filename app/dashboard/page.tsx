import Link from 'next/link'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getOwnerSession } from '@/lib/dashboard/guard'
import { isFeatureEnabled } from '@/lib/env'
import { sellingOpen } from '@/lib/marketplace/sellerAccess'
import { activePostLimit, aiQuota, canAccess } from '@/lib/stripe/features'
import { buildEntityUrl } from '@/lib/listings/url'
import { GetListedEmptyState } from '@/components/dashboard/GetListedEmptyState'
import { PostJobCard } from '@/components/dashboard/PostJobCard'
import { YourBrandCard } from '@/components/dashboard/YourBrandCard'
import { jobQuotaFor } from '@/lib/stripe/jobPostings'
import { postJobQuotaLine } from '@/lib/listings/jobEntryPoints'
import { loadOpenClaims, openClaimNames, resolvePostingReadiness } from '@/lib/jobs/postingReadiness'
import { FreeMonthNotice } from './FreeMonthNotice'
import { PlanStrip } from '@/components/dashboard/PlanStrip'
import { getOwnerPlan } from '@/lib/services/billing/ownerPlan'
import { PAGE_COOKIE, pickPageId } from '@/lib/account/shellNav'
import { getUnreadMessageCount } from '@/lib/messaging/loaders'
import { countReceiptsToVerify } from '@/lib/dashboard/receiptsToVerify'
import { getWritingAllowance } from '@/lib/ai/allowance'
import { descriptionDone, needsYouItems, pageChecklist } from '@/lib/dashboard/home'
import { countOrdersToShip } from '@/lib/marketplace/orders/toShip'
import { oneThingToday } from '@/lib/dashboard/oneThing'
import { countReviewsToAnswer, hasOwnerShared, loadHomeSnapshot } from '@/lib/dashboard/homeData'
import { BusinessHeader } from '@/components/dashboard/home/BusinessHeader'
import { NeedsYou } from '@/components/dashboard/home/NeedsYou'
import { LockedSnapshot, Snapshot } from '@/components/dashboard/home/Snapshot'
import { FinishYourPage } from '@/components/dashboard/home/FinishYourPage'
import { PageToDoList } from '@/components/account/refresh/PageToDoList'
import { loadFinishData } from '@/lib/listings/finishData'
import { checklistForPage, pageToDos } from '@/lib/listings/pageToDos'
import { SharePageCard } from '@/components/dashboard/home/SharePageCard'
import { shareCardCookieName, showShareCard } from '@/lib/dashboard/shareCard'
import { QuickActions } from '@/components/dashboard/home/QuickActions'
import { WriteWithAi } from '@/components/dashboard/home/WriteWithAi'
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

  // Ticket 422: Business Home on the kit, only while the refresh is on. Each
  // block keeps its test ids and words; flag off, today's markup is untouched.
  const fresh = isFeatureEnabled('signedInRefresh')

  if (noPages && fresh) {
    return (
      <div className={PAGE} data-testid="business-home-empty">
        <PageHeader eyebrow="Your Business" title="My Business" />
        <FreeMonthNotice fresh />
        <PostJobCard readiness={postingReadiness} quotaLine={postJobLine} fresh />
        <GetListedEmptyState
          claimsInReview={openClaimNames(openClaims)}
          forPlan={from === 'upgrade'}
          fresh
        />
      </div>
    )
  }

  if (noPages) {
    return (
      <div className="max-w-3xl space-y-6">
        <h1 className="font-headline text-2xl text-brand-black">My Business</h1>
        <FreeMonthNotice />
        <YourBrandCard userId={owner.user.id} />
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

  // Ticket 237: the owner's plan. Free pages read no analytics at all.
  const [ownerPlan, snapshot, reviewsToAnswer, messagesUnread, receiptsToVerify, allowance, ordersToShip, finish] =
    await Promise.all([
      getOwnerPlan(supabase, owner.user.id, listings),
      hasNumbers ? loadHomeSnapshot(supabase, listing.id) : Promise.resolve(null),
      listing.status === 'published'
        ? countReviewsToAnswer(supabase, listing.id)
        : Promise.resolve(0),
      messagingOn ? getUnreadMessageCount(supabase) : Promise.resolve(undefined),
      receiptsOn ? countReceiptsToVerify(owner.user.id, [listing.id]) : Promise.resolve(undefined),
      hasNumbers ? getWritingAllowance(listing.id, listing.tier) : Promise.resolve(null),
      sellingOpen() ? countOrdersToShip([listing.id]) : Promise.resolve(undefined),
      refresh ? loadFinishData(supabase, listing.id, owner.user.id) : Promise.resolve(null),
    ])

  const needs = needsYouItems({
    pageId: listing.id,
    messagesUnread,
    receiptsToVerify,
    ordersToShip,
    reviewsToAnswer,
    publicUrl,
    status: listing.status,
    canReply: canAccess(listing.tier, 'review_response'),
  })
  const checklist = pageChecklist({
    cover: !!listing.cover_image_path,
    tagline: !!listing.tagline,
    description: descriptionDone(details?.description),
    contact: !!details?.phone || !!details?.website_url,
    cta: !!details?.cta_type,
  })

  // Ticket 367: One Thing Today, with the habits flag. A post is suggested
  // only when the plan can run one and none is live or scheduled.
  const habitsOn = isFeatureEnabled('habits')
  const limit = activePostLimit(listing.tier)
  const canPost = isFeatureEnabled('happeningNow') && (limit === null || limit > 0)
  let hasActivePost = false
  if (habitsOn && canPost) {
    const { data: active, error: postsError } = await supabase
      .from('listing_posts')
      .select('id')
      .eq('listing_id', listing.id)
      .eq('status', 'active')
      .gt('ends_at', new Date().toISOString())
      .limit(1)
    // A failed read suggests nothing about posts rather than the wrong thing.
    hasActivePost = postsError ? true : (active?.length ?? 0) > 0
  }
  const oneThing = habitsOn
    ? oneThingToday({ pageId: listing.id, checklist, canPost, hasActivePost, now: new Date() })
    : null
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
      ? await hasOwnerShared(supabase, listing.id)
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

  const quick = (
    <QuickActions
      pageId={listing.id}
      posts={isFeatureEnabled('happeningNow')}
      shop={isFeatureEnabled('marketplaceOpen') || sellingOpen()}
      share={shareProps && { ...shareProps, autoOpen: sharePage?.id === listing.id }}
      fresh={fresh}
    />
  )

  return (
    <div className={fresh ? PAGE : 'max-w-4xl space-y-6'} data-testid="business-home" data-page-id={listing.id}>
      {fresh ? (
        <OwnerHomeHeader
          pageId={listing.id}
          name={listing.name}
          status={listing.status}
          tier={listing.tier}
          publicUrl={publicUrl}
        />
      ) : (
        <BusinessHeader
          pageId={listing.id}
          name={listing.name}
          status={listing.status}
          tier={listing.tier}
          publicUrl={publicUrl}
        />
      )}

      {/* Founder 12-21: Quick Actions near the top on the refresh. */}
      {fresh && quick}

      <FreeMonthNotice fresh={fresh} />

      {fresh ? <OwnerNeedsYou items={needs} oneThing={oneThing} /> : <NeedsYou items={needs} oneThing={oneThing} />}

      {snapshot ? (
        fresh ? (
          <OwnerSnapshot snapshot={snapshot} insightsHref={`/dashboard/pages/${listing.id}/analytics`} />
        ) : (
          <Snapshot snapshot={snapshot} insightsHref={`/dashboard/pages/${listing.id}/analytics`} />
        )
      ) : fresh ? (
        <OwnerLockedSnapshot />
      ) : (
        <LockedSnapshot />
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
          show={fresh ? 3 : undefined}
          plusLabel={fresh}
        />
      ) : fresh ? (
        <OwnerFinish pageId={listing.id} items={checklist} />
      ) : (
        <FinishYourPage pageId={listing.id} items={checklist} />
      )}

      {shareProps && showShareCard({ checklistDone, status: listing.status, shared, closed }) && (
        <SharePageCard {...shareProps} fresh={fresh} />
      )}

      {!fresh && quick}

      {showAi &&
        (fresh ? (
          <OwnerWriteWithAi listingId={listing.id} listingName={listing.name} quota={quota} />
        ) : (
          <WriteWithAi listingId={listing.id} listingName={listing.name} quota={quota} />
        ))}

      <PostJobCard readiness={postingReadiness} quotaLine={postJobLine} fresh={fresh} />

      <YourBrandCard userId={owner.user.id} />

      {ownerPlan && (fresh ? <OwnerPlanStrip plan={ownerPlan} /> : <PlanStrip plan={ownerPlan} />)}

      {others > 0 && fresh && <OwnerOtherPages others={others} />}

      {others > 0 && !fresh && (
        <p className="font-body text-sm text-charcoal-soft" data-testid="home-other-pages">
          You have {others} other {others === 1 ? 'page' : 'pages'}. Switch pages from the menu, or
          see{' '}
          <Link
            href="/dashboard/pages"
            className="font-semibold text-amber underline-offset-2 hover:underline"
          >
            All My Pages
          </Link>
          .
        </p>
      )}
    </div>
  )
}
