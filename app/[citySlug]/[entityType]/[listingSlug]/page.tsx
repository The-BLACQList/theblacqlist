import { notFound } from 'next/navigation'
import type { Metadata } from 'next'

import { createClient } from '@/lib/supabase/server'
import { getRequestUser } from '@/lib/supabase/requestUser'
import { IS_PRODUCTION, isFeatureEnabled } from '@/lib/env'
import { listingMark } from '@/lib/map/listingMark'
import { getEntityPageFromDB } from '@/lib/listings/entityPage'
import { buildEntityUrl } from '@/lib/listings/url'
import { ownReviewForUpdate } from '@/lib/reviews/updates'
import { listingMetaText } from '@/lib/listings/seo'
import { buildJobPostingJsonLd } from '@/lib/listings/jobPosting'
import { buildJsonLd } from '@/lib/listings/jsonLd'
import { trackServerEvent } from '@/lib/analytics/server'
import { ANALYTICS_EVENTS, SERVER_ONLY_EVENTS } from '@/lib/analytics/constants'
import { EntityQuickActionBar } from '@/components/entity-page/EntityQuickActionBar'
import { HappeningNowBanner } from '@/components/entity-page/HappeningNowBanner'
import { EntityTemplateOutlet } from '@/components/entity-page/templates/EntityTemplateOutlet'
import { recordTourWitness } from '@/lib/tour/witness'
import { showShoppedHere } from '@/lib/spend/receipt-prefill'
import { listSendAsPages, loadListingMessaging } from '@/lib/messaging/loaders'
import { MessageComposer } from '@/components/messaging/MessageComposer'
import { composerMounted } from '@/lib/messaging/rules'
import { postingKind } from '@/lib/messaging/postings'
import { chaptersEligible, chaptersRequested } from '@/lib/entity-page/chapters-eligibility'
import { ChaptersPage } from '@/components/entity-page/chapters/ChaptersPage'
import { StorefrontChapters } from '@/components/entity-page/chapters/StorefrontChapters'
import { buildChapterData } from '@/components/entity-page/chapters/model'
import { listingFamily, liveStorefrontPreset } from '@/components/entity-page/chapters/live'
import { LookHero } from '@/components/entity-page/chapters/heroes/LookHero'
import { loadCategoryGroupSlug } from '@/lib/entity-page/category-group'
import { loadPageLook } from '@/lib/entity-page/page-look'
import { isPageLook, resolveLook } from '@/lib/entity-page/look'

// No `revalidate` declared on purpose: PublicHeader reads cookies in the root
// layout, so every route is already dynamic and a revalidate here is dead —
// declaring one would misstate the page's render mode (M4.9).

interface PageProps {
  params: Promise<{ citySlug: string; entityType: string; listingSlug: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { citySlug, entityType, listingSlug } = await params
  const entity = await getEntityPageFromDB(listingSlug)

  if (!entity) {
    return { title: 'Not Found' }
  }

  const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://theblacqlist.com'
  const canonicalUrl = `${BASE_URL}${buildEntityUrl(entityType, citySlug, listingSlug)}`

  const locationLabel = entity.city ? `${entity.city.name}, ${entity.city.state_abbr}` : null
  // The owner's own search text wins when set (ticket 126).
  const { title, description } = listingMetaText({
    name: entity.name,
    tagline: entity.tagline,
    categoryName: entity.category.name,
    locationLabel,
    metaTitle: entity.meta_title,
    metaDescription: entity.meta_description,
  })

  // The branded "Look what I found on The BLACQList" card is the link preview
  // everywhere (Facebook, X, Threads, iMessage, WhatsApp). It draws the owner's
  // cover inside it when there is one, and an all-brand card when there isn't,
  // so every business now has a preview image.
  const ogImage = {
    url: `${BASE_URL}/api/share-card/listing/${encodeURIComponent(listingSlug)}?format=og`,
    width: 1200,
    height: 630,
    alt: `${entity.name} on The BLACQList`,
  }

  return {
    title,
    description,
    alternates: { canonical: canonicalUrl },
    ...(entity.noindex && { robots: { index: false, follow: true } }),
    openGraph: {
      title: entity.name,
      description: entity.tagline,
      url: canonicalUrl,
      images: [ogImage],
    },
    twitter: {
      card: 'summary_large_image',
      title: entity.name,
      description,
      images: [ogImage],
    },
  }
}

function buildEventJsonLd(
  entity: Awaited<ReturnType<typeof getEntityPageFromDB>>,
  entityType: string
) {
  if (!entity || !entity.event) return null
  const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://theblacqlist.com'
  const ev = entity.event

  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: entity.name,
    description: ev.description || entity.tagline,
    url: `${BASE_URL}${buildEntityUrl(entityType, entity.city?.slug, entity.slug)}`,
    startDate: ev.starts_at,
    ...(ev.ends_at && { endDate: ev.ends_at }),
    eventAttendanceMode: ev.is_online
      ? 'https://schema.org/OnlineEventAttendanceMode'
      : 'https://schema.org/OfflineEventAttendanceMode',
    location: ev.is_online
      ? { '@type': 'VirtualLocation', url: ev.ticket_url ?? `${BASE_URL}` }
      : {
          '@type': 'Place',
          name: ev.venue_name ?? entity.name,
          address: [ev.venue_address, ev.city_name, ev.state_abbr].filter(Boolean).join(', '),
        },
    ...(ev.ticket_url && {
      offers: {
        '@type': 'Offer',
        url: ev.ticket_url,
        ...(ev.price_text && { description: ev.price_text }),
        ...(ev.tickets_sold_out && { availability: 'https://schema.org/SoldOut' }),
      },
    }),
    ...(ev.organizer && { organizer: { '@type': 'Organization', name: ev.organizer.name } }),
  }

  return jsonLd
}

export default async function EntityPage({ params, searchParams }: PageProps) {
  const { citySlug, entityType, listingSlug } = await params
  const { layout, look: lookParam } = await searchParams
  // Ticket 375: the page and the viewer are read side by side, and both are
  // request-cached, so generateMetadata, the header and this page share them.
  const [entity, user] = await Promise.all([getEntityPageFromDB(listingSlug), getRequestUser()])

  if (!entity) notFound()

  // Which template renders the page is EntityTemplateOutlet's call, not this
  // file's — it covers all eight entity types exhaustively. These two booleans
  // survive only because structured data still branches by schema.org type,
  // which is a different question from layout.
  const isEvent = entity.entity_type === 'event'
  const isJob = entity.entity_type === 'job'
  const jsonLd = isEvent
    ? buildEventJsonLd(entity, entityType)
    : isJob
      ? buildJobPostingJsonLd(entity, entityType)
      : buildJsonLd(entity, entityType)

  const supabase = await createClient()
  const isOwner = !!user && entity.owner_user_id === user.id

  // Fire-and-forget page view event — never awaited so it can't delay rendering
  trackServerEvent({
    event_name: ANALYTICS_EVENTS.PAGE_VIEW,
    entity_id: entity.id,
    entity_type: 'listing',
    user_id: user?.id ?? null,
  })
  // Happening now (part F): the banner shows the first post, so that one is
  // the one counted as seen. getEntityPageFromDB fills it only with the flag on.
  const happeningNow = entity.happeningNow ?? []
  const firstPost = happeningNow[0]
  if (firstPost) {
    trackServerEvent({
      event_name: SERVER_ONLY_EVENTS.POST_VIEW,
      entity_id: entity.id,
      entity_type: 'listing',
      user_id: user?.id ?? null,
      properties: { post_id: firstPost.id, surface: 'page' },
    })
  }

  // Ticket 231: the chapters layout for listings with enough to fill it
  // (ticket 324: every type but events and jobs). Off in production until FEATURE_LISTING_CHAPTERS is set; on a
  // Preview or local dev, ?layout=chapters opts in. ?layout=stack forces
  // today's page. See lib/entity-page/chapters-eligibility.ts.
  const useChapters =
    chaptersRequested({
      flagOn: isFeatureEnabled('listingChapters'),
      production: IS_PRODUCTION,
      layout,
    }) && chaptersEligible(entity)

  // Ticket 375: everything below needs only the page and the viewer, so it
  // runs at once instead of one read after another.
  const [, viewerState, messaging, [groupSlug, pageLook]] = await Promise.all([
    // Tour evidence: an enrolled tester opened a listing that isn't their own —
    // the ownership check lives inside recordTourWitness. Swallows all failures.
    recordTourWitness('listing_opened', { listingOwnerId: entity.owner_user_id }),
    // Saved / reviewed, for a signed-in viewer only.
    user
      ? Promise.all([
          supabase
            .from('saves')
            .select('id')
            .eq('user_id', user.id)
            .eq('listing_id', entity.id)
            .maybeSingle(),
          isOwner
            ? Promise.resolve({ data: null, own: null })
            : supabase
                .from('reviews')
                .select('id, status, rating, created_at')
                .eq('reviewer_user_id', user.id)
                .eq('listing_id', entity.id)
                .maybeSingle()
                // Ticket 478: "You Reviewed This Place", with Add an Update.
                // Chained here, so it runs beside the other reads.
                .then(({ data }) => ownReviewForUpdate(data).then((own) => ({ data, own }))),
        ])
      : null,
    // In-app messaging depends on who is looking (signed out, the owner, a
    // customer with a thread already, a blocked customer), so it is resolved
    // here and not in the shared loader. Fail-soft: undefined keeps the old
    // mailto: CTA. A new object, so a cached loader result is never mutated.
    // Jobs and events (part H) follow their linked page's inbox switch, or their
    // own when unlinked, and stop taking new messages once closed or over.
    loadListingMessaging(supabase, {
      listingId: entity.id,
      ownerUserId: entity.owner_user_id,
      viewerId: user?.id ?? null,
      listingPath: buildEntityUrl(entityType, citySlug, listingSlug),
      entityType: entity.entity_type,
    }),
    // Ticket 324: the sections follow the category's group. Only looked up for
    // a full page; null (no group, or the lookup failed) falls back to the
    // subcategory and the listing type.
    // Ticket 325: the look the owner chose (Starter and up), read fail-soft;
    // nothing saved, a plan below Starter or no column yet shows the family's
    // suggested look.
    useChapters
      ? Promise.all([
          loadCategoryGroupSlug(supabase, entity.category?.slug),
          loadPageLook(supabase, entity.id),
        ])
      : Promise.resolve([null, null] as const),
  ])
  const initialSaved = !!viewerState?.[0].data
  const hasReviewed = !!viewerState?.[1].data
  const ownReview = viewerState?.[1].own ?? null
  const pageEntity = messaging ? { ...entity, messaging } : entity
  // Mounted in thread mode too, so "Message sent" survives the refresh that
  // follows the first send (composerMounted).
  const showComposer = composerMounted(messaging?.mode)
  // "Send as": a page owner can write as one of their own live pages. Not on
  // jobs (people apply, not pages); the list still tells the composer which
  // inbox the sender reads.
  const sendAsPages =
    showComposer && user ? await listSendAsPages(supabase, user.id, entity.id) : []
  const posting = postingKind(entity.entity_type)

  return (
    // `data-tour-listing` lets the Tester Tour remember this page so a step row
    // can offer "Back to {name}" instead of Discover (lib/tour/targets.ts).
    // Public facts only: the id and the name are already in the page.
    <div
      className="min-h-screen"
      data-tour-listing={entity.id}
      data-tour-listing-name={entity.name}
    >
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}
      {useChapters ? (
        (() => {
          const preset = liveStorefrontPreset(pageEntity, { groupSlug })
          // The owner's Preview Page link (?look=) shows a look before it is
          // saved; nobody else can switch it, and the plan still decides.
          const look = resolveLook({
            pageLook: isOwner && isPageLook(lookParam) ? lookParam : pageLook,
            tier: entity.tier,
            family: listingFamily(pageEntity, groupSlug),
          })
          const data = buildChapterData(pageEntity, preset, new Date(), {
            initialSaved,
            userId: user?.id ?? null,
            isOwner,
            hasReviewed,
            ownReview,
            path: buildEntityUrl(entityType, citySlug, listingSlug),
            quietStatus: isFeatureEnabled('discoverRefresh'),
            mark: isFeatureEnabled('discoverRefresh') ? listingMark(entity) : undefined,
          })
          // Keyed by listing id for the same reason as the outlet below.
          return (
            <ChaptersPage key={entity.id} data={data} type="storefront">
              <StorefrontChapters
                data={data}
                preset={preset}
                hero={<LookHero look={look} data={data} coverAlt={preset.coverAlt} />}
              />
            </ChaptersPage>
          )
        })()
      ) : (
        <>
          {/* QuickActionBar — Client, appears on scroll */}
          {/* getEntityPageFromDB only returns published listings (and closed
          jobs, which showShoppedHere refuses), so "published" holds here. */}
          <EntityQuickActionBar
            entity={pageEntity}
            initialSaved={initialSaved}
            showShoppedHere={showShoppedHere({
              signedIn: Boolean(user),
              entityType: entity.entity_type,
              collectiveOpen: isFeatureEnabled('collectiveOpen'),
            })}
          />

          {/* Happening now posts (part F), above every template's hero. */}
          {happeningNow.length > 0 && <HappeningNowBanner posts={happeningNow} now={new Date()} />}

          {/* Every listing type renders through its own template — the outlet
          picks it, and each template owns its full page including the
          immersive hero. Before PR 6 this was a four-way nested ternary with a
          separately-mounted shared hero above it.

          Keyed by listing id so a listing-to-listing navigation (and a Back
          restore) remounts every client component under it, instead of
          reconciling a new entity into instances still holding the previous
          listing's state. Added after a tester's review, written with one
          listing in the URL, landed on the listing visited before it
          (2026-09-19). The client-side Back path did not reproduce it under
          Playwright; the key makes the invariant hold regardless of path. */}
          <EntityTemplateOutlet
            key={entity.id}
            entity={pageEntity}
            initialSaved={initialSaved}
            userId={user?.id ?? null}
            isOwner={isOwner}
            hasReviewed={hasReviewed}
            ownReview={ownReview}
          />
        </>
      )}

      {/* One composer per page. It opens for every link to #send-message (the
          hero, the quick bar, the inquiry band, the services links). */}
      {showComposer && (
        <MessageComposer
          listingId={entity.id}
          businessName={entity.name}
          sendAsPages={sendAsPages}
          postingKind={posting}
        />
      )}
    </div>
  )
}
