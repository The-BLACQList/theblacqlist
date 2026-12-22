import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ExternalLink, Share2 } from 'lucide-react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { IS_PRODUCTION, isFeatureEnabled } from '@/lib/env'
import { requireOwner } from '@/lib/dashboard/guard'
import { buildJobPriceLine, type JobPriceLine } from '@/lib/listings/jobPriceLine'
import {
  hasPaidJobPosting,
  jobQuotaFor,
  JOB_LIMIT_ENFORCED_FROM,
  JOB_POSTING_PRICE_DISPLAY,
} from '@/lib/stripe/jobPostings'
import { buildEntityUrl } from '@/lib/listings/url'
import { BasicInfoSection } from '@/components/dashboard/BasicInfoSection'
import { EventDetailsSection } from '@/components/dashboard/EventDetailsSection'
import { EventMediaSections } from '@/components/dashboard/EventMediaSections'
import { EventTicketsSection } from '@/components/dashboard/EventTicketsSection'
import { JobDetailsSection } from '@/components/dashboard/JobDetailsSection'
import { SeoSection } from '@/components/dashboard/SeoSection'
import { PublishSection } from '@/components/dashboard/PublishSection'
import { isEventOver } from '@/lib/events/eventOver'
import { toLocalInput } from '@/lib/events/localInput'
import { loadFinishData } from '@/lib/listings/finishData'
import { PageFinishView } from '@/components/listings/PageFinishView'
import { loadHeldFinds } from '@/lib/import/heldServer'
import { getWritingAllowance } from '@/lib/ai/allowance'
import { loadOpenSuggestions } from '@/lib/ai/openSuggestions'
import { growthIsOpen, offerPremiumTo, premiumIsOpen } from '@/lib/marketplace/entitlements'
import { OWNER_MANAGES_LINE, postJobInviteOpen } from '@/lib/listings/ownerLine'
import { initialTab } from '@/lib/listings/editTabs'
import { initialSection } from '@/lib/listings/sectionTiles'
import { toOwnerPosts } from '@/lib/listings/happeningNow'
import { dealsAllowed, toOwnerDeals } from '@/lib/listings/deals'
import { OwnerShareButton } from '@/components/dashboard/OwnerShareButton'
import { loadOwnerWhereSold } from '@/lib/listings/whereSoldOwner'
import { itemHelp } from '@/lib/ai/itemHelpServer'
import { loadPageLookPanel } from '@/lib/entity-page/page-look'
import { statusLabel } from '@/lib/dashboard/home'
import { EditHeader } from '@/components/signed-in/owner/EditHeader'
import { BTN_SECONDARY } from '@/components/signed-in/member/look'

interface Props {
  params: Promise<{ entityId: string }>
  searchParams: Promise<{ tab?: string | string[]; section?: string | string[]; fill?: string | string[] }>
}

export default async function EditPage({ params, searchParams }: Props) {
  const [{ entityId }, { tab, section, fill }] = await Promise.all([params, searchParams])
  const owner = await requireOwner()
  const supabase = await createClient()

  const { data: listing } = await supabase
    .from('listings')
    .select(
      `
      id, name, slug, status, trust_tier, entity_type, tier, tagline, meta_title, meta_description,
      created_at, cover_image_path,
      cities(slug, name)
    `
    )
    .eq('id', entityId)
    .eq('owner_user_id', owner.user.id)
    .is('deleted_at', null)
    .maybeSingle()

  if (!listing) notFound()
  // Ticket 423: the editor's header in the ToolPage frame while the refresh is on.
  const fresh = isFeatureEnabled('signedInRefresh')
  const freshAttrs = fresh ? { 'data-testid': 'tool-page', 'data-tool': 'edit' } : {}

  // Events use a dedicated editor — the business-shaped sections below don't apply.
  if (listing.entity_type === 'event') {
    const sbEvent = supabase as unknown as SupabaseClient
    const [{ data: eventRow }, { data: ownerBusinesses }] = await Promise.all([
      sbEvent
        .from('listing_details_event')
        .select(
          'starts_at, ends_at, is_online, venue_name, venue_address, city_text, state, ticket_url, price_text, cta_type, tickets_sold_out, ticket_notes, description, organizer_listing_id'
        )
        .eq('listing_id', listing.id)
        .maybeSingle(),
      supabase
        .from('listings')
        .select('id, name')
        .eq('owner_user_id', owner.user.id)
        .neq('entity_type', 'event')
        .is('deleted_at', null)
        .order('name'),
    ])
    const cityE = listing.cities as { slug: string; name: string } | null
    const publicUrlE = buildEntityUrl(listing.entity_type, cityE?.slug, listing.slug)

    return (
      <div className="max-w-2xl space-y-6" {...freshAttrs}>
        {fresh ? (
          <EditHeader
            page={{ name: listing.name, status: listing.status ?? 'draft' }}
            kind="Event"
            viewHref={publicUrlE || null}
          />
        ) : (
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="font-headline text-2xl text-brand-black">{listing.name}</h1>
              <div className="flex items-center gap-2 mt-1">
                <span
                  className={`px-2 py-0.5 rounded-full font-subhead text-xs font-semibold ${
                    listing.status === 'published'
                      ? 'bg-green-100 text-green-700'
                      : listing.status === 'pending'
                        ? 'bg-amber-100 text-amber-700'
                        : 'bg-charcoal/10 text-charcoal-soft'
                  }`}
                >
                  {statusLabel(listing.status)}
                </span>
                <span className="font-subhead text-xs text-amber">Event</span>
              </div>
            </div>
            {publicUrlE && (
              <Link
                href={publicUrlE}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 inline-flex items-center gap-1.5 font-subhead text-xs text-charcoal-soft hover:text-brand-black transition-colors"
              >
                Preview <ExternalLink className="size-3" aria-hidden="true" />
              </Link>
            )}
          </div>
        )}

        <PublishSection
          listingId={listing.id}
          status={listing.status}
          trustTier={listing.trust_tier}
          entityType={listing.entity_type}
          eventOver={isEventOver(eventRow?.starts_at, eventRow?.ends_at)}
        />

        <BasicInfoSection
          listingId={listing.id}
          name={listing.name}
          tagline={listing.tagline}
          forEvent
        />

        <EventDetailsSection
          listingId={listing.id}
          name={listing.name}
          event={
            eventRow
              ? {
                  ...eventRow,
                  starts_local: toLocalInput(eventRow.starts_at),
                  ends_local: toLocalInput(eventRow.ends_at),
                }
              : null
          }
          businesses={(ownerBusinesses ?? []) as { id: string; name: string }[]}
          aiHelp={await itemHelp(listing.tier, 'event_description')}
        />

        <EventTicketsSection listingId={listing.id} tickets={eventRow ?? null} />

        <EventMediaSections
          supabase={sbEvent}
          userId={owner.user.id}
          listing={listing}
          citySlug={cityE?.slug ?? null}
        />

        <SeoSection
          listingId={listing.id}
          metaTitle={listing.meta_title}
          metaDescription={listing.meta_description}
          name={listing.name}
          description={(eventRow as { description?: string | null } | null)?.description ?? null}
        />
      </div>
    )
  }

  // Jobs use a dedicated editor for the same reason events do.
  if (listing.entity_type === 'job') {
    const sbJob = supabase as unknown as SupabaseClient
    const [{ data: jobRow }, { data: ownerBusinesses }] = await Promise.all([
      sbJob
        .from('listing_details_job')
        .select(
          'description, employment_type, workplace_type, salary_min, salary_max, salary_period, salary_currency, apply_url, apply_email, closes_at, hiring_listing_id'
        )
        .eq('listing_id', listing.id)
        .maybeSingle(),
      supabase
        .from('listings')
        .select('id, name')
        .eq('owner_user_id', owner.user.id)
        .neq('entity_type', 'job')
        .is('deleted_at', null)
        .order('name'),
    ])
    const cityJ = listing.cities as { slug: string; name: string } | null
    const publicUrlJ = buildEntityUrl(listing.entity_type, cityJ?.slug, listing.slug)
    // Postgres `numeric` arrives as a string over PostgREST — coerce before the
    // number inputs get it, or the defaultValue silently mismatches.
    const jobRaw = jobRow as Record<string, unknown> | null
    const num = (v: unknown) => (v === null || v === undefined ? null : Number(v))
    const job = jobRaw
      ? {
          description: (jobRaw.description as string | null) ?? null,
          employment_type: jobRaw.employment_type as string,
          workplace_type: jobRaw.workplace_type as string,
          salary_min: num(jobRaw.salary_min),
          salary_max: num(jobRaw.salary_max),
          salary_period: (jobRaw.salary_period as string | null) ?? null,
          salary_currency: (jobRaw.salary_currency as string | null) ?? 'USD',
          apply_url: (jobRaw.apply_url as string | null) ?? null,
          apply_email: (jobRaw.apply_email as string | null) ?? null,
          closes_at: (jobRaw.closes_at as string | null) ?? null,
          hiring_listing_id: (jobRaw.hiring_listing_id as string | null) ?? null,
        }
      : null

    // E-2 Model C — the cost line above the submit button. Deliberately mirrors
    // the ladder in `submitJobForReview` minus the writes: same flag, same
    // grandfather cutoff, same already-paid check, same quota call. A rung where
    // submitting costs nothing has no line. If the two ever disagree, this file
    // is the one that is wrong — the action re-derives all of it, and refuses to
    // open checkout unless the line here said there is a charge (ticket 273).
    let jobPrice: JobPriceLine | undefined
    if (isFeatureEnabled('paidPostings') && listing.status === 'draft') {
      const grandfathered =
        !!listing.created_at && new Date(listing.created_at) < new Date(JOB_LIMIT_ENFORCED_FROM)
      const paidRead = grandfathered
        ? ({ ok: true, value: true } as const)
        : await hasPaidJobPosting(supabase, listing.id)

      // A failed read says the cost comes later; it never guesses a price.
      if (!paidRead.ok) jobPrice = buildJobPriceLine(null, JOB_POSTING_PRICE_DISPLAY, true)
      else if (!paidRead.value) {
        jobPrice = buildJobPriceLine(
          await jobQuotaFor(supabase, owner.user.id),
          JOB_POSTING_PRICE_DISPLAY,
          true
        )
      }
    }

    return (
      <div className="max-w-2xl space-y-6" {...freshAttrs}>
        {fresh ? (
          <EditHeader
            page={{ name: listing.name, status: listing.status ?? 'draft' }}
            kind="Job"
            viewHref={publicUrlJ || null}
          />
        ) : (
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="font-headline text-2xl text-brand-black">{listing.name}</h1>
              <div className="flex items-center gap-2 mt-1">
                <span
                  className={`px-2 py-0.5 rounded-full font-subhead text-xs font-semibold ${
                    listing.status === 'published'
                      ? 'bg-green-100 text-green-700'
                      : listing.status === 'pending'
                        ? 'bg-amber-100 text-amber-700'
                        : 'bg-charcoal/10 text-charcoal-soft'
                  }`}
                >
                  {statusLabel(listing.status)}
                </span>
                <span className="font-subhead text-xs text-amber">Job</span>
              </div>
            </div>
            {publicUrlJ && (
              <Link
                href={publicUrlJ}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 inline-flex items-center gap-1.5 font-subhead text-xs text-charcoal-soft hover:text-brand-black transition-colors"
              >
                Preview <ExternalLink className="size-3" aria-hidden="true" />
              </Link>
            )}
          </div>
        )}

        <PublishSection
          listingId={listing.id}
          status={listing.status}
          trustTier={listing.trust_tier}
          entityType={listing.entity_type}
          jobPrice={jobPrice}
        />

        <BasicInfoSection listingId={listing.id} name={listing.name} tagline={listing.tagline} />

        <JobDetailsSection
          listingId={listing.id}
          title={listing.name}
          job={job}
          businesses={(ownerBusinesses ?? []) as { id: string; name: string }[]}
          aiHelp={await itemHelp(listing.tier, 'job_description')}
        />

        <SeoSection
          listingId={listing.id}
          metaTitle={listing.meta_title}
          metaDescription={listing.meta_description}
          name={listing.name}
          description={job?.description ?? null}
        />
      </div>
    )
  }

  // Every other page (business, creative, service provider, vendor) edits in
  // the same side-by-side finish view a new owner uses (ticket 129).
  const dealsOn = isFeatureEnabled('coupons')
  // The full page is on in production with its flag; off production a
  // ?layout=chapters link turns it on (chaptersRequested).
  const fullPageOn = isFeatureEnabled('listingChapters') || !IS_PRODUCTION
  const [
    data,
    allowance,
    growthOpen,
    premiumOpen,
    inboxOpen,
    postRows,
    dealRows,
    premiumForDeals,
    whereSold,
    pageLook,
    heldFinds,
  ] = await Promise.all([
    loadFinishData(supabase, listing.id, owner.user.id),
    getWritingAllowance(listing.id, listing.tier),
    // Limit notes offer Growth to a Starter page only while it is for sale.
    growthIsOpen(),
    // The extra buttons note offers Premium to a Growth page only while it is for sale.
    offerPremiumTo(listing.tier),
    // Inbox switch: null hides the section (flag off, or the read failed).
    isFeatureEnabled('messaging')
      ? supabase
          .from('listings')
          .select('messaging_enabled')
          .eq('id', listing.id)
          .maybeSingle()
          .then(({ data: row, error }) => (error || !row ? null : row.messaging_enabled))
      : Promise.resolve(null),
    // Happening now card (part F): null hides it (flag off, or the read failed).
    isFeatureEnabled('happeningNow')
      ? supabase
          .from('listing_posts')
          .select(
            'id, headline, body, image_path, button_label, button_url, starts_at, ends_at, status, created_at'
          )
          .eq('listing_id', listing.id)
          .order('created_at', { ascending: false })
          .then(({ data: rows, error }) => (error ? null : rows))
      : Promise.resolve(null),
    // Deals section (part G): null hides it (flag off, or the read failed).
    dealsOn
      ? supabase
          .from('listing_deals')
          .select('id, title, description, code, terms, starts_at, ends_at, status, created_at')
          .eq('listing_id', listing.id)
          .order('created_at', { ascending: false })
          .then(({ data: rows, error }) => (error ? null : rows))
      : Promise.resolve(null),
    // The deals note offers Premium to any page below it while it is for sale.
    dealsOn && !dealsAllowed(listing.tier) ? premiumIsOpen() : Promise.resolve(false),
    // Order on and the "Where to find us" tab (part D): null hides them.
    isFeatureEnabled('orderWhereSold')
      ? loadOwnerWhereSold(supabase, listing.id)
      : Promise.resolve(null),
    // Page Look picker (ticket 325): wherever the full page can show. null
    // hides it (events and jobs, or the read failed).
    fullPageOn ? loadPageLookPanel(supabase, listing.id) : Promise.resolve(null),
    // Ticket 399: what the import kept for after an upgrade. [] hides the card.
    isFeatureEnabled('importFullFill') ? loadHeldFinds(listing.id) : Promise.resolve([]),
  ])
  if (!data) notFound()
  // Writing help sits inside the fields (ticket 138). Off means the switch is
  // off, so the page renders exactly as it did before.
  const writingHelp =
    allowance.state === 'off'
      ? undefined
      : {
          allowance,
          initial:
            allowance.state === 'ready'
              ? await loadOpenSuggestions(supabase as unknown as SupabaseClient, listing.id)
              : {},
        }
  const cityB = listing.cities as { slug: string; name: string } | null
  // Ticket 158: a claimed (or higher) page says so in the same words the
  // approval emails use. Jobs are posted from a live page only.
  const ownerManages = listing.trust_tier !== 'unclaimed'
  const showPostJob = ownerManages && listing.status === 'published' && postJobInviteOpen()
  return (
    <div className="max-w-[1100px] space-y-6" {...freshAttrs}>
      {fresh ? (
        <EditHeader
          page={{ name: listing.name, status: listing.status ?? 'draft' }}
          kind={cityB?.name ?? null}
          viewHref={data.publicUrl || null}
          share={
            listing.status === 'published' &&
            data.publicUrl && (
              <OwnerShareButton
                listingId={listing.id}
                listingName={listing.name}
                listingSlug={listing.slug}
                publicPath={data.publicUrl}
                categoryName={data.categoryName}
                cityName={cityB?.name ?? null}
                testId="edit-share-page"
                className={BTN_SECONDARY}
              >
                Share Your Page <Share2 className="size-4" aria-hidden="true" />
              </OwnerShareButton>
            )
          }
          note={
            ownerManages && (
              <>
                {OWNER_MANAGES_LINE}
                {showPostJob && (
                  <>
                    {' '}
                    <Link
                      href="/add-job"
                      className="font-subhead font-semibold text-amber underline underline-offset-4"
                    >
                      Post a Job
                    </Link>
                  </>
                )}
              </>
            )
          }
        />
      ) : (
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h1 className="font-headline text-2xl text-brand-black">{listing.name}</h1>
          <div className="flex items-center gap-2 mt-1">
            <span
              className={`px-2 py-0.5 rounded-full font-subhead text-xs font-semibold ${
                listing.status === 'published'
                  ? 'bg-green-100 text-green-700'
                  : listing.status === 'pending'
                    ? 'bg-amber-100 text-amber-700'
                    : 'bg-charcoal/10 text-charcoal-soft'
              }`}
            >
              {statusLabel(listing.status)}
            </span>
            {cityB && <p className="font-body text-xs text-charcoal-soft">{cityB.name}</p>}
          </div>
          {ownerManages && (
            <p className="mt-2 font-body text-sm text-charcoal">
              {OWNER_MANAGES_LINE}
              {showPostJob && (
                <>
                  {' '}
                  <Link
                    href="/add-job"
                    className="font-subhead font-semibold text-brand-black underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
                  >
                    Post a Job
                  </Link>
                </>
              )}
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-4">
          {/* Ticket 359: the owner's own post, for a live page only. */}
          {listing.status === 'published' && data.publicUrl && (
            <OwnerShareButton
              listingId={listing.id}
              listingName={listing.name}
              listingSlug={listing.slug}
              publicPath={data.publicUrl}
              categoryName={data.categoryName}
              cityName={cityB?.name ?? null}
              testId="edit-share-page"
              className="inline-flex items-center gap-1.5 font-subhead text-xs font-semibold text-amber hover:text-brand-black transition-colors"
            >
              Share Your Page <Share2 className="size-3" aria-hidden="true" />
            </OwnerShareButton>
          )}
          {data.publicUrl && (
            <Link
              href={data.publicUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-subhead text-xs text-charcoal-soft hover:text-brand-black transition-colors"
            >
              {listing.status === 'published' ? 'View live page' : 'Preview'}{' '}
              <ExternalLink className="size-3" aria-hidden="true" />
            </Link>
          )}
        </div>
      </div>
      )}

      <PageFinishView
        data={data}
        mode="edit"
        fillCard={isFeatureEnabled('fillFromSite')}
        findServices={isFeatureEnabled('importFullFill')}
        heldFinds={heldFinds}
        openImport={fill === '1'}
        storageUrl={`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public`}
        writingHelp={writingHelp}
        growthOpen={growthOpen}
        premiumOpen={premiumOpen}
        inbox={inboxOpen === null ? undefined : { open: inboxOpen }}
        initialTab={initialTab(tab)}
        // Ticket 395: section tiles; `?section=` (or the old `?tab=`) opens one.
        sectionTiles={isFeatureEnabled('editSectionTiles')}
        initialSection={initialSection(section, tab)}
        happeningNow={
          postRows ? { posts: toOwnerPosts(postRows), now: new Date().toISOString() } : undefined
        }
        deals={
          dealRows
            ? {
                deals: toOwnerDeals(dealRows),
                now: new Date().toISOString(),
                premiumOpen: premiumForDeals,
              }
            : undefined
        }
        whereSold={whereSold ?? undefined}
        pageLook={
          pageLook
            ? {
                ...pageLook,
                previewUrl: isFeatureEnabled('listingChapters')
                  ? data.publicUrl
                  : `${data.publicUrl}?layout=chapters`,
              }
            : undefined
        }
      />
    </div>
  )
}
