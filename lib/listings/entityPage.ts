import { cache } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { noteReadError, soft } from '@/lib/observability/readErrors'
import { attachLevels } from '@/lib/listings/levelRows'
import { buildEntityUrl } from '@/lib/listings/url'
import { resolveMediaPath } from '@/lib/listings/coverImage'
import { canAccess, socialLinksShowOnPage, teamMemberLimit } from '@/lib/stripe/features'
import { capDescription, capList, shownLimits } from '@/lib/stripe/downgrade'
import { countsTowardPlan } from '@/lib/listings/creatorAttributes'
import { showsHighlight } from '@/lib/constants/listing'
import { ownTown, stateSpellings } from '@/lib/listings/place'
import { mergeRelated, RELATED_LIMIT } from '@/lib/listings/related'
import { listingVideoPublicUrl } from '@/lib/video/listingVideo'
import { resolvePageButtons, toExtraButtons } from '@/lib/listings/pageButtons'
import { isFeatureEnabled } from '@/lib/env'
import { shownPosts, toOwnerPosts, toPublicPost } from '@/lib/listings/happeningNow'
import { shownDeals, toOwnerDeals, toPublicDeal } from '@/lib/listings/deals'
import { STOCKIST_SELECT, toOrderLinks, toStockists } from '@/lib/listings/whereSold'
import { entityLogo } from '@/lib/listings/logo'
import { isPriceRange } from '@/lib/listings/facts'
import { loadProfileShop } from '@/lib/marketplace/profileShop'
import { TEAM_COLUMNS, toOwnerTeam, toPublicTeam, type OwnerTeamMember } from '@/lib/listings/team'
import {
  CREDENTIAL_COLUMNS,
  credentialsShowOn,
  toOwnerCredentials,
  toPublicCredentials,
  type OwnerCredential,
} from '@/lib/listings/credentials'
import { toBookingSettings } from '@/lib/listings/booking'
import { albumsAllowed, toAlbumMap, withAlbums } from '@/lib/listings/photoAlbums'
import {
  DOCUMENT_COLUMNS,
  documentsShowOn,
  toOwnerDocuments,
  toPublicDocuments,
  type OwnerDocument,
} from '@/lib/listings/documents'
import {
  HIGHLIGHT_COLUMNS,
  highlightsShowOn,
  toOwnerHighlights,
  toPublicHighlights,
  type OwnerHighlight,
} from '@/lib/listings/highlights'
import {
  HOURS_OVERRIDE_COLUMNS,
  hoursOverrideWindow,
  toHoursOverrides,
} from '@/lib/listings/hoursOverrides'
import {
  LOCATION_LINK_COLUMNS,
  coversLocations,
  toLocationLinkRows,
  toLocationLinks,
  type LocationListingRow,
} from '@/lib/listings/locations'
import type {
  BookingConfig,
  EntityPageData,
  EntityAttributeGroup,
  EntityLink,
  EntityFaq,
  EntityVideo,
  EventDetails,
  JobDetails,
  JobHiring,
  LocationLink,
  OrganizerEvent,
  BusinessDetails,
  WeeklyHours,
  HoursOverride,
  SocialLinks,
  CTAType,
  GalleryImage,
  ReviewItem,
  ReviewCriterion,
  ReviewCriterionAverage,
} from '@/types'
import type { DiscoveryEntity } from '@/types'

/**
 * The page's videos in the owner's order (ticket 105). Each row is a link or
 * an uploaded file; the table's check allows only one of the two per row.
 */
function toVideos(rows: unknown): EntityVideo[] {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL
  type VideoRow = { id: string; kind: string; embed_url: string | null; file_path: string | null }
  return ((rows as VideoRow[] | null) ?? []).flatMap((v): EntityVideo[] => {
    if (v.kind === 'file' && v.file_path) {
      return base ? [{ id: v.id, embed_url: null, file_url: listingVideoPublicUrl(base, v.file_path) }] : []
    }
    if (v.kind === 'embed' && v.embed_url) return [{ id: v.id, embed_url: v.embed_url, file_url: null }]
    return []
  })
}

// Internal type matching the Supabase nested select result
type RawRow = {
  id: string
  slug: string
  name: string
  tagline: string | null
  meta_title: string | null
  meta_description: string | null
  noindex: boolean
  entity_type: string
  location_type: string
  trust_tier: string
  tier: string
  source: string | null
  ownership_label: string
  is_featured: boolean
  is_sponsored: boolean
  logo_path: string | null
  cover_image_path: string | null
  avg_rating: number | null
  review_count: number
  save_count: number
  ships_nationwide: boolean
  service_area_description: string | null
  owner_user_id: string | null
  category_id: string
  // Selected for the related-listings query, which prefers same-city matches.
  // Nullable: a national/online listing may have no city row.
  city_id: string | null
  categories: { name: string; slug: string } | null
  cities: {
    name: string
    slug: string
    states: { code: string } | null
  } | null
  listing_details_business: {
    description: string | null
    address_line_1: string | null
    address_line_2: string | null
    city_text: string | null
    state: string | null
    zip: string | null
    phone: string | null
    email: string | null
    website_url: string | null
    social_instagram: string | null
    social_facebook: string | null
    social_linkedin: string | null
    social_tiktok: string | null
    social_youtube: string | null
    social_twitter: string | null
    cta_type: string
    cta_url: string | null
    cta_label_override: string | null
    hours: unknown
    ships_nationwide: boolean
    lat: number | null
    lng: number | null
    founded_year: number | null
    price_range: string | null
    accepts_reservations: boolean | null
  } | null
}

const LISTING_SELECT = `
  id, slug, name, tagline, meta_title, meta_description, noindex,
  entity_type, location_type, trust_tier, tier, source,
  ownership_label,
  is_featured, is_sponsored, logo_path, cover_image_path,
  avg_rating, review_count, save_count, ships_nationwide, service_area_description,
  owner_user_id, category_id, city_id,
  categories!listings_category_id_fkey(name, slug),
  cities!listings_city_id_fkey(
    name, slug,
    states!cities_state_id_fkey(code)
  ),
  listing_details_business(
    description, address_line_1, address_line_2, city_text,
    state, zip, phone, email, website_url,
    social_instagram, social_facebook, social_linkedin,
    social_tiktok, social_youtube, social_twitter,
    cta_type, cta_url, cta_label_override, hours, ships_nationwide, lat, lng,
    founded_year, price_range, accepts_reservations
  )
`

/** The same read, kept to rows whose details match a filter. */
const SAME_STATE_SELECT = LISTING_SELECT.replace(
  'listing_details_business(',
  'listing_details_business!inner('
)

function toDiscoveryEntity(raw: RawRow): DiscoveryEntity {
  return {
    id: raw.id,
    slug: raw.slug,
    name: raw.name,
    tagline: raw.tagline ?? '',
    description: raw.listing_details_business?.description ?? '',
    entity_type: raw.entity_type as DiscoveryEntity['entity_type'],
    location_type: raw.location_type as DiscoveryEntity['location_type'],
    trust_tier: raw.trust_tier as DiscoveryEntity['trust_tier'],
    tier: raw.tier as DiscoveryEntity['tier'],
    ownership_label: raw.ownership_label as DiscoveryEntity['ownership_label'],
    is_featured: raw.is_featured,
    is_sponsored: raw.is_sponsored,
    logo_path: raw.logo_path,
    cover_image_path: raw.cover_image_path,
    avg_rating: raw.avg_rating,
    review_count: raw.review_count,
    save_count: raw.save_count,
    category: raw.categories ?? { name: 'General', slug: 'general' },
    city: raw.cities
      ? { name: raw.cities.name, slug: raw.cities.slug, state_abbr: raw.cities.states?.code ?? '' }
      : null,
    ...(raw.cities
      ? {}
      : {
          town: ownTown(
            raw.location_type,
            raw.listing_details_business?.city_text,
            raw.listing_details_business?.state
          ),
        }),
  }
}

/**
 * One read per request (ticket 375): `generateMetadata` and the page both ask
 * for the same slug, and React `cache()` lets the second ask reuse the first.
 * Callers must not mutate the result; the page spreads it into a new object
 * when it adds messaging. Outside a render (the share card route, the flow
 * check) `cache()` does not memoise, so those still read fresh every time.
 */
export const getEntityPageFromDB = cache(loadEntityPage)

async function loadEntityPage(slug: string): Promise<EntityPageData | null> {
  const supabase = await createClient()

  // Ticket 342: every read below goes through soft(), which reports a failed
  // read (Vercel log + Sentry + the listing flow check) and hands back the
  // result, so each part's own fallback still applies.
  const { data } = await soft(
    'listing',
    supabase
      .from('listings')
      .select(LISTING_SELECT)
      .eq('slug', slug)
      // Ticket 155: a job past its closing date is 'closed', and its page stays up
      // with the closed banner so shared links keep working. Jobs only: a closed
      // status on any other entity type is never public (the RLS policy agrees).
      .or('status.eq.published,and(status.eq.closed,entity_type.eq.job)')
      .is('deleted_at', null)
      .maybeSingle()
  )

  if (!data) return null
  const raw = data as unknown as RawRow

  const sb = supabase as unknown as SupabaseClient

  // Related listings, in two passes. This used to be a single query matching
  // category_id alone, which put a job posting under a restaurant's "You Might
  // Also Like" whenever they shared a category, and happily suggested a business
  // three states away. Both passes now pin entity_type — a related card for a
  // restaurant should be a restaurant — and the first also pins the city, so a
  // local listing surfaces local neighbours before national ones.
  //
  // A national or online-only listing with no city row matches other city-less
  // listings instead: that is its actual cohort, not an arbitrary city's. One
  // with its own town outside our cities (ticket 506) matches its state.
  const relatedBase = (select: string = LISTING_SELECT) =>
    supabase
      .from('listings')
      .select(select)
      .eq('entity_type', raw.entity_type)
      .eq('category_id', raw.category_id)
      .eq('status', 'published')
      .is('deleted_at', null)
      .neq('id', raw.id)
      .order('save_count', { ascending: false })
      .limit(RELATED_LIMIT)

  const ownState = ownTown(
    raw.location_type,
    raw.listing_details_business?.city_text,
    raw.listing_details_business?.state
  )?.state_abbr

  const relatedLocalQuery = raw.city_id
    ? relatedBase().eq('city_id', raw.city_id)
    : ownState
      ? relatedBase(SAME_STATE_SELECT).in('listing_details_business.state', stateSpellings(ownState))
      : relatedBase().is('city_id', null)

  // The Shop section (ticket 186): Growth+ with the marketplace open. Started
  // now so it runs beside the reads below; it never fails the page.
  const shopPromise = loadProfileShop(raw)
  // Team members (ticket 107): Growth+ business pages. Fail-soft: the table
  // may not be migrated yet, and a read error just means no team block.
  const teamPromise: Promise<OwnerTeamMember[]> = teamShowsOn(raw)
    ? soft(
        'team',
        sb
          .from('listing_team_members')
          .select(TEAM_COLUMNS)
          .eq('listing_id', raw.id)
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: true })
          .limit(100)
      ).then(
        ({ data, error }) => (error ? [] : toOwnerTeam(data)),
        () => []
      )
    : Promise.resolve([])
  // Credentials, awards and press (ticket 192): Starter+ business pages.
  // Fail-soft the same way: no table yet, or a read error, means no block.
  const credentialsPromise: Promise<OwnerCredential[]> = credentialsShowOn(raw)
    ? soft(
        'credentials',
        sb
          .from('listing_credentials')
          .select(CREDENTIAL_COLUMNS)
          .eq('listing_id', raw.id)
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: true })
          .limit(50)
      ).then(
        ({ data, error }) => (error ? [] : toOwnerCredentials(data)),
        () => []
      )
    : Promise.resolve([])
  // Documents (ticket 194): Starter+ business pages. Fail-soft: no table yet,
  // or a read error, means no downloads row.
  const documentsPromise: Promise<OwnerDocument[]> = documentsShowOn(raw)
    ? soft(
        'documents',
        sb
          .from('listing_documents')
          .select(DOCUMENT_COLUMNS)
          .eq('listing_id', raw.id)
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: true })
          .limit(20)
      ).then(
        ({ data, error }) => (error ? [] : toOwnerDocuments(data)),
        () => []
      )
    : Promise.resolve([])
  // Highlights (ticket 195): Starter+ business pages. Fail-soft, as documents.
  const highlightsPromise: Promise<OwnerHighlight[]> = highlightsShowOn(raw)
    ? soft(
        'highlights',
        sb
          .from('listing_highlights')
          .select(HIGHLIGHT_COLUMNS)
          .eq('listing_id', raw.id)
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: true })
          .limit(20)
      ).then(
        ({ data, error }) => (error ? [] : toOwnerHighlights(data)),
        () => []
      )
    : Promise.resolve([])
  // Holiday and special hours (ticket 196): every plan, business pages only.
  // The next 30 days with a day's slack either side; the page narrows the
  // window in the viewer's time zone. Fail-soft, as highlights.
  const hoursWindow = hoursOverrideWindow(new Date())
  const hoursOverridesPromise: Promise<HoursOverride[]> =
    raw.entity_type === 'job' || raw.entity_type === 'event'
      ? Promise.resolve([])
      : soft(
          'hours_overrides',
          sb
            .from('listing_hours_overrides')
            .select(HOURS_OVERRIDE_COLUMNS)
            .eq('listing_id', raw.id)
            .gte('date', hoursWindow.from)
            .lte('date', hoursWindow.to)
            .order('date', { ascending: true })
            .limit(40)
        ).then(
          ({ data, error }) => (error ? [] : toHoursOverrides(data)),
          () => []
        )
  // Photo albums (ticket 193): Growth+ pages. A separate read so a database
  // without the column yet still shows the photos, just ungrouped.
  const albumsPromise: Promise<Record<string, string>> = albumsAllowed(raw.tier)
    ? soft(
        'photo_albums',
        sb
          .from('media_attachments')
          .select('id, album')
          .eq('entity_type', 'listing')
          .eq('entity_id', raw.id)
          .not('album', 'is', null)
          .limit(200)
      ).then(
        ({ data, error }) => (error ? {} : toAlbumMap(data)),
        () => ({})
      )
    : Promise.resolve({})
  // AI-Made tags (ticket 300): every plan. A separate read for the same reason
  // as albums: before the column exists the photos still show, untagged.
  const aiMadePromise: Promise<ReadonlySet<string>> = soft(
    'ai_made',
    sb
      .from('media_attachments')
      .select('id')
      .eq('entity_type', 'listing')
      .eq('entity_id', raw.id)
      .eq('ai_made', true)
      .limit(200)
  ).then(
    ({ data, error }) =>
      error ? new Set<string>() : new Set(((data as { id: string }[] | null) ?? []).map((r) => r.id)),
    () => new Set<string>()
  )
  // Booking requests (ticket 109): Premium business pages with an owner, the
  // flag on and the owner's form switched on. Fail-soft like the team read.
  const bookingPromise: Promise<BookingConfig | null> = bookingShowsOn(raw)
    ? soft(
        'booking',
        sb
          .from('listing_booking_settings')
          .select('enabled, prompt, ask_date, ask_party_size')
          .eq('listing_id', raw.id)
          .maybeSingle()
      ).then(
        ({ data, error }) => {
          const settings = error ? null : toBookingSettings(data)
          return settings?.enabled
            ? {
                prompt: settings.prompt,
                askDate: settings.ask_date,
                askPartySize: settings.ask_party_size,
              }
            : null
        },
        () => null
      )
    : Promise.resolve(null)

  // Other locations (ticket 110): the pages the owner linked as one business.
  // Shown on a page its owner's Premium plan covers (ticket 238), from either
  // side of the link. Fail-soft like the reads above.
  const locationsPromise: Promise<LocationLink[]> = locationsShowOn(raw)
    ? loadLocations(sb, raw.id).catch((err: unknown) => {
        noteReadError('locations', err)
        return []
      })
    : Promise.resolve([])

  const nowIso = new Date().toISOString()
  const [
    { data: servicesData },
    { data: mediaData },
    { data: reviewsData },
    { data: relatedLocalData },
    { data: relatedAnywhereData },
    { data: attrData },
    { data: videoData },
    { data: peakData },
    { data: serviceGroupData },
    { data: linksData },
    { data: faqData },
    { data: buttonData },
    { data: criteriaData },
    { data: postData },
    { data: dealData },
    { data: orderLinkData },
    { data: stockistData },
  ] = await Promise.all([
    // services has no deleted_at: rows are hard-deleted (deleteService).
    // A deleted_at filter here failed every read, so pages showed no services (341).
    soft(
      'services',
      supabase
        .from('services')
        .select('id, name, description, price_display, display_order')
        .eq('listing_id', raw.id)
        .order('display_order')
    ),
    soft(
      'photos',
      supabase
        .from('media_attachments')
        .select('id, file_path, alt_text, display_order')
        .eq('entity_type', 'listing')
        .eq('entity_id', raw.id)
        .eq('is_approved', true)
        .order('display_order')
    ),
    soft(
      'reviews',
      supabase
        .from('reviews')
        .select(
          'id, rating, title, body, created_at, published_at, is_verified_purchase, reviewer_user_id, owner_response, owner_responded_at'
        )
        .eq('listing_id', raw.id)
        .eq('status', 'published')
        // Ticket 479: newest written first, to match the dates shown.
        .order('created_at', { ascending: false })
        .limit(10)
    ),
    soft('related_local', relatedLocalQuery),
    soft('related_anywhere', relatedBase()),
    soft(
      'attributes',
      sb
        .from('listing_attributes')
        .select(
          `attribute_values(
          name, slug, icon, display_order, group_id,
          attribute_groups(name, slug, display_order)
        )`
        )
        .eq('listing_id', raw.id)
    ),
    // Fail-soft: listing_videos (20261020000000) may not be migrated yet, so
    // it is queried on its own and a missing table just means no videos.
    soft(
      'videos',
      sb
        .from('listing_videos')
        .select('id, kind, embed_url, file_path')
        .eq('listing_id', raw.id)
        .order('position', { ascending: true })
        .order('created_at', { ascending: true })
    ),
    // Fail-soft for the same reason: peak_tier comes with the same migration,
    // and keeping it out of LISTING_SELECT means a database without it still
    // renders the page, untrimmed.
    soft('peak_tier', sb.from('listings').select('peak_tier').eq('id', raw.id).maybeSingle()),
    // Fail-soft: services.group_label may not be migrated yet — queried separately
    // so offerings still render flat until the column exists.
    soft('service_groups', sb.from('services').select('id, group_label').eq('listing_id', raw.id)),
    // Owner-managed flexible links (booking, menu, order, socials, …). Separate
    // query so an empty/missing set never affects the rest of the page.
    soft(
      'links',
      sb
        .from('listing_links')
        .select('id, link_type, url, label, display_order')
        .eq('listing_id', raw.id)
        .order('display_order', { ascending: true })
    ),
    // Fail-soft: listing_faqs may not be migrated yet — queried separately so its
    // absence returns { data: null } and the page still renders.
    soft(
      'faqs',
      sb
        .from('listing_faqs')
        .select('id, question, answer, display_order, is_visible')
        .eq('listing_id', raw.id)
        .eq('is_visible', true)
        .order('display_order', { ascending: true })
    ),
    // Extra buttons (part B). Fail-soft: listing_buttons may not be migrated yet.
    soft(
      'buttons',
      sb
        .from('listing_buttons')
        .select('id, type, value, label_override, position')
        .eq('listing_id', raw.id)
        .order('position', { ascending: true })
        .order('created_at', { ascending: true })
    ),
    // Fail-soft: review_criteria may not be migrated yet — drives the optional
    // per-criterion rows in the review form and the category-average summary.
    soft(
      'review_criteria',
      sb
        .from('review_criteria')
        .select('id, name, display_order')
        .eq('is_active', true)
        .order('display_order', { ascending: true })
    ),
    // Happening now posts (part F). Fail-soft, and only read with the flag on.
    // Live ones only, filtered here as well as in RLS: the owner's own client
    // can also read their drafts and scheduled posts.
    postsShowOn(raw.entity_type)
      ? soft(
          'posts',
          sb
            .from('listing_posts')
            .select('id, headline, body, image_path, button_label, button_url, starts_at, ends_at, status, created_at')
            .eq('listing_id', raw.id)
            .eq('status', 'active')
            .lte('starts_at', nowIso)
            .gt('ends_at', nowIso)
            .order('created_at', { ascending: true })
            .limit(50)
        )
      : Promise.resolve({ data: null }),
    // Deals (part G). Fail-soft, and only read with the flag on. Live ones
    // only, as for posts: the owner's own client can read their drafts too.
    dealsShowOn(raw.entity_type)
      ? soft(
          'deals',
          sb
            .from('listing_deals')
            .select('id, title, description, code, terms, starts_at, ends_at, status, created_at')
            .eq('listing_id', raw.id)
            .eq('status', 'active')
            .lte('starts_at', nowIso)
            .or(`ends_at.is.null,ends_at.gt."${nowIso}"`)
            .order('created_at', { ascending: true })
            .limit(50)
        )
      : Promise.resolve({ data: null }),
    // "Order on" links and "Find us at" stores (part D). Fail-soft, and only
    // read with the flag on.
    whereSoldShowOn(raw.entity_type)
      ? soft(
          'order_links',
          sb.from('listing_order_platforms').select('platform, url').eq('listing_id', raw.id)
        )
      : Promise.resolve({ data: null }),
    whereSoldShowOn(raw.entity_type)
      ? soft(
          'stockists',
          sb.from('listing_stockists').select(STOCKIST_SELECT).eq('listing_id', raw.id).limit(50)
        )
      : Promise.resolve({ data: null }),
  ])

  const shop = await shopPromise
  // The first ones the page's plan shows, in the owner's order.
  const team = toPublicTeam(await teamPromise, teamMemberLimit(raw.tier), resolveMediaPath)
  const credentials = toPublicCredentials(await credentialsPromise)
  const albumById = await albumsPromise
  const aiMadeIds = await aiMadePromise
  const documents = toPublicDocuments(
    await documentsPromise,
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
  )
  const highlights = toPublicHighlights(await highlightsPromise)
  const hoursOverrides = await hoursOverridesPromise
  const booking = await bookingPromise
  const locations = await locationsPromise

  // After a move to a lower plan, content over the new plan's limits is hidden
  // here and only here: nothing is deleted, and an upgrade shows it all again
  // (lib/stripe/downgrade.ts). A page that never paid is never trimmed.
  const caps = shownLimits(raw.tier, (peakData as { peak_tier: string | null } | null)?.peak_tier)

  // Group the listing's attributes for display (Identity & Ownership, Amenities, …).
  type AttrRow = {
    attribute_values: {
      name: string
      slug: string
      icon: string | null
      display_order: number
      attribute_groups: { name: string; slug: string; display_order: number } | null
    } | null
  }
  // The creator groups and Cuisine don't count toward the plan's limit, so they
  // are never trimmed (lib/listings/creatorAttributes.ts countsTowardPlan).
  const attrGroupMap = new Map<
    string,
    {
      name: string
      slug: string
      order: number
      values: { name: string; slug: string; icon: string | null; order: number }[]
    }
  >()
  for (const row of (attrData as AttrRow[] | null) ?? []) {
    const v = row.attribute_values
    const g = v?.attribute_groups
    if (!v || !g || !showsHighlight(v.slug, raw.ownership_label)) continue
    if (!attrGroupMap.has(g.slug)) {
      attrGroupMap.set(g.slug, { name: g.name, slug: g.slug, order: g.display_order, values: [] })
    }
    attrGroupMap.get(g.slug)!.values.push({
      name: v.name,
      slug: v.slug,
      icon: v.icon,
      order: v.display_order,
    })
  }
  let attrRoom = caps.attributes
  const attributes: EntityAttributeGroup[] = Array.from(attrGroupMap.values())
    .sort((a, b) => a.order - b.order)
    .map((g) => {
      let values = g.values.sort((a, b) => a.order - b.order)
      if (attrRoom !== null && countsTowardPlan(g.slug)) {
        const { shown } = capList(values, attrRoom)
        attrRoom -= shown.length
        values = shown
      }
      return { group: g.name, values: values.map(({ name, slug, icon }) => ({ name, slug, icon })) }
    })
    .filter((g) => g.values.length > 0)

  // Review author names: first name + last initial ("Jasmine R."), founder
  // 2026-11-19. profiles is own-read only, so a visitor cannot read it; the
  // review_author_names() function returns only the short name, for authors of
  // published reviews on this listing. Fail-soft: no names → "A Customer".
  const reviewerNameMap: Record<string, string> = {}
  if ((reviewsData ?? []).some((r) => r.reviewer_user_id)) {
    const { data: authorNames } = await soft(
      'review_author_names',
      supabase.rpc('review_author_names', { p_listing_id: raw.id })
    )
    for (const a of authorNames ?? []) {
      if (a.reviewer_user_id && a.short_name) reviewerNameMap[a.reviewer_user_id] = a.short_name
    }
  }

  // Per-criterion review scores for the published reviews we display. Fail-soft:
  // if review_ratings isn't migrated, every review simply shows no breakdown.
  const reviewIds = (reviewsData ?? []).map((r) => r.id)
  const reviewCriteriaMap = new Map<string, { name: string; rating: number; order: number }[]>()
  const criteriaAgg = new Map<string, { name: string; order: number; sum: number; count: number }>()
  const reviewPhotoMap = new Map<string, GalleryImage[]>()
  if (reviewIds.length > 0) {
    const storageBase = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
    const [{ data: ratingsData }, { data: reviewMedia }] = await Promise.all([
      soft(
        'review_ratings',
        sb
          .from('review_ratings')
          .select('review_id, rating, review_criteria(name, display_order)')
          .in('review_id', reviewIds)
      ),
      // Approved review photos only (RLS also gates on the review being published).
      soft(
        'review_photos',
        supabase
          .from('media_attachments')
          .select('id, entity_id, file_path, alt_text')
          .eq('entity_type', 'review')
          .in('entity_id', reviewIds)
          .eq('is_approved', true)
          .order('created_at', { ascending: true })
      ),
    ])
    type RatingRow = {
      review_id: string
      rating: number
      review_criteria: { name: string; display_order: number } | null
    }
    for (const row of (ratingsData as RatingRow[] | null) ?? []) {
      const c = row.review_criteria
      if (!c) continue
      const list = reviewCriteriaMap.get(row.review_id) ?? []
      list.push({ name: c.name, rating: row.rating, order: c.display_order })
      reviewCriteriaMap.set(row.review_id, list)
      const agg = criteriaAgg.get(c.name) ?? {
        name: c.name,
        order: c.display_order,
        sum: 0,
        count: 0,
      }
      agg.sum += row.rating
      agg.count += 1
      criteriaAgg.set(c.name, agg)
    }
    for (const m of (reviewMedia ?? []) as {
      id: string
      entity_id: string
      file_path: string
      alt_text: string | null
    }[]) {
      const list = reviewPhotoMap.get(m.entity_id) ?? []
      list.push({
        id: m.id,
        src: `${storageBase}/storage/v1/object/public/listing-media/${m.file_path}`,
        alt: m.alt_text ?? '',
      })
      reviewPhotoMap.set(m.entity_id, list)
    }
  }
  const reviewCriteriaAverages: ReviewCriterionAverage[] = Array.from(criteriaAgg.values())
    .sort((a, b) => a.order - b.order)
    .map((a) => ({ name: a.name, average: Math.round((a.sum / a.count) * 10) / 10, count: a.count }))

  const reviewCriteria: ReviewCriterion[] = (
    (criteriaData as { id: string; name: string }[] | null) ?? []
  ).map((c) => ({ id: c.id, name: c.name }))

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
  const images: GalleryImage[] = withAlbums(
    capList(mediaData ?? [], caps.photos).shown.map((m) => ({
      id: m.id,
      src: `${supabaseUrl}/storage/v1/object/public/listing-media/${m.file_path}`,
      alt: m.alt_text ?? '',
      ...(aiMadeIds.has(m.id) ? { aiMade: true } : {}),
    })),
    albumById
  )

  const reviews: ReviewItem[] = (reviewsData ?? []).map((r) => ({
    id: r.id,
    rating: r.rating,
    title: r.title ?? null,
    body: r.body ?? null,
    created_at: r.created_at ?? null,
    published_at: r.published_at ?? null,
    is_verified_purchase: r.is_verified_purchase,
    reviewer_display_name: r.reviewer_user_id
      ? (reviewerNameMap[r.reviewer_user_id] ?? null)
      : null,
    owner_response: r.owner_response ?? null,
    owner_responded_at: r.owner_responded_at ?? null,
    criteria: (reviewCriteriaMap.get(r.id) ?? [])
      .sort((a, b) => a.order - b.order)
      .map(({ name, rating }) => ({ name, rating })),
    photos: reviewPhotoMap.get(r.id) ?? [],
  }))

  const serviceGroupMap = new Map<string, string | null>()
  for (const row of (serviceGroupData as { id: string; group_label: string | null }[] | null) ?? []) {
    serviceGroupMap.set(row.id, row.group_label ?? null)
  }

  type LinkRow = { id: string; link_type: string; url: string; label: string | null }
  const links: EntityLink[] = ((linksData as LinkRow[] | null) ?? [])
    .filter((l) => typeof l.url === 'string' && /^https:\/\//i.test(l.url))
    .map((l) => ({ id: l.id, type: l.link_type, url: l.url, label: l.label ?? null }))

  type FaqRow = { id: string; question: string; answer: string }
  const faqs: EntityFaq[] = capList(
    ((faqData as FaqRow[] | null) ?? []).filter((f) => f.question && f.answer),
    caps.faqs
  ).shown.map((f) => ({ id: f.id, question: f.question, answer: f.answer }))

  const det = raw.listing_details_business
  const cityData = raw.cities
  const showSocials = socialLinksShowOnPage(raw.source, raw.tier, raw.entity_type)

  const details: BusinessDetails = {
    description: capDescription(det?.description ?? '', caps.descriptionChars),
    address: det?.address_line_1 ?? null,
    address_line2: det?.address_line_2 ?? null,
    city_name: det?.city_text ?? cityData?.name ?? null,
    state_abbr: det?.state ?? cityData?.states?.code ?? null,
    zip: det?.zip ?? null,
    phone: det?.phone ?? null,
    email: det?.email ?? null,
    website_url: det?.website_url ?? null,
    social: (showSocials
      ? {
          instagram: det?.social_instagram ?? null,
          facebook: det?.social_facebook ?? null,
          linkedin: det?.social_linkedin ?? null,
          tiktok: det?.social_tiktok ?? null,
          youtube: det?.social_youtube ?? null,
          twitter: det?.social_twitter ?? null,
        }
      : {
          instagram: null,
          facebook: null,
          linkedin: null,
          tiktok: null,
          youtube: null,
          twitter: null,
        }) as SocialLinks,
    cta_type: (det?.cta_type ?? 'learn-more') as CTAType,
    cta_url: det?.cta_url ?? null,
    cta_label_override: det?.cta_label_override ?? null,
    ships_nationwide: det?.ships_nationwide ?? raw.ships_nationwide,
    videos: capList(toVideos(videoData), caps.videos).shown,
    hours: (det?.hours as WeeklyHours | null) ?? null,
    // Only a real pin counts. The map route applies the same number check.
    lat: typeof det?.lat === 'number' ? det.lat : null,
    lng: typeof det?.lng === 'number' ? det.lng : null,
    // The facts line (ticket 189). The columns' CHECKs hold the same rules;
    // anything else reads as left blank.
    founded_year: typeof det?.founded_year === 'number' ? det.founded_year : null,
    price_range: isPriceRange(det?.price_range) ? det.price_range : null,
    accepts_reservations:
      typeof det?.accepts_reservations === 'boolean' ? det.accepts_reservations : null,
    services: (servicesData ?? []).map((s) => ({
      id: s.id,
      name: s.name,
      description: s.description ?? '',
      price: s.price_display,
      group: serviceGroupMap.get(s.id) ?? null,
    })),
  }

  // Event detail — fetched only for event listings (fail-soft: a not-yet-migrated
  // listing_details_event table simply yields a null event and the page degrades).
  let event: EventDetails | null = null
  if (raw.entity_type === 'event') {
    const { data: ev } = await soft(
      'event_details',
      sb
        .from('listing_details_event')
        .select(
          'description, starts_at, ends_at, timezone, is_online, venue_name, venue_address, city_text, state, ticket_url, price_text, cta_type, cta_url, tickets_sold_out, ticket_notes, organizer_listing_id'
        )
        .eq('listing_id', raw.id)
        .maybeSingle()
    )
    if (ev) {
      const e = ev as {
        description: string | null
        starts_at: string
        ends_at: string | null
        timezone: string | null
        is_online: boolean
        venue_name: string | null
        venue_address: string | null
        city_text: string | null
        state: string | null
        ticket_url: string | null
        price_text: string | null
        cta_type: string
        cta_url: string | null
        tickets_sold_out: boolean
        ticket_notes: string | null
        organizer_listing_id: string | null
      }
      let organizer: { name: string; url: string } | null = null
      if (e.organizer_listing_id) {
        const { data: org } = await soft(
          'event_organizer',
          supabase
            .from('listings')
            .select('name, slug, entity_type, cities(slug)')
            .eq('id', e.organizer_listing_id)
            .eq('status', 'published')
            .is('deleted_at', null)
            .maybeSingle()
        )
        if (org) {
          organizer = {
            name: org.name,
            url: buildEntityUrl(
              org.entity_type,
              (org.cities as { slug: string } | null)?.slug,
              org.slug
            ),
          }
        }
      }
      event = {
        description: e.description ?? '',
        starts_at: e.starts_at,
        ends_at: e.ends_at,
        timezone: e.timezone,
        is_online: e.is_online,
        venue_name: e.venue_name,
        venue_address: e.venue_address,
        city_name: e.city_text ?? cityData?.name ?? null,
        state_abbr: e.state ?? cityData?.states?.code ?? null,
        ticket_url: e.ticket_url,
        price_text: e.price_text,
        cta_type: e.cta_type,
        cta_url: e.cta_url,
        tickets_sold_out: e.tickets_sold_out,
        ticket_notes: e.ticket_notes,
        organizer,
      }
    }
  }

  // Job detail — fetched only for job listings. Same fail-soft contract as the event
  // block above: an unmigrated listing_details_job yields a null job and the page degrades
  // rather than throwing.
  let job: JobDetails | null = null
  if (raw.entity_type === 'job') {
    const { data: jb } = await soft(
      'job_details',
      sb
        .from('listing_details_job')
        .select(
          'description, employment_type, workplace_type, salary_min, salary_max, salary_period, salary_currency, apply_url, apply_email, posted_at, closes_at, cta_type, cta_url, hiring_listing_id'
        )
        .eq('listing_id', raw.id)
        .maybeSingle()
    )
    if (jb) {
      const j = jb as {
        description: string | null
        employment_type: string
        workplace_type: string
        salary_min: number | string | null
        salary_max: number | string | null
        salary_period: string | null
        salary_currency: string
        apply_url: string | null
        apply_email: string | null
        posted_at: string
        closes_at: string | null
        cta_type: string
        cta_url: string | null
        hiring_listing_id: string | null
      }
      let hiring: JobHiring | null = null
      if (j.hiring_listing_id) {
        const { data: co } = await soft(
          'job_hiring',
          supabase
            .from('listings')
            .select('name, slug, entity_type, tagline, logo_path, cities(slug, name)')
            .eq('id', j.hiring_listing_id)
            .eq('status', 'published')
            .is('deleted_at', null)
            .maybeSingle()
        )
        if (co) {
          const coCity = co.cities as { slug: string; name: string } | null
          hiring = {
            name: co.name,
            url: buildEntityUrl(co.entity_type, coCity?.slug, co.slug),
            logoUrl: resolveMediaPath(co.logo_path),
            tagline: co.tagline || null,
            cityName: coCity?.name ?? null,
          }
        }
      }
      // Postgres `numeric` arrives as a string over PostgREST — coerce here so the
      // renderer and the JSON-LD builder both get real numbers.
      const num = (v: number | string | null): number | null =>
        v === null || v === '' ? null : Number(v)
      job = {
        description: j.description ?? '',
        employment_type: j.employment_type,
        workplace_type: j.workplace_type,
        salary_min: num(j.salary_min),
        salary_max: num(j.salary_max),
        salary_period: j.salary_period,
        salary_currency: j.salary_currency,
        apply_url: j.apply_url,
        apply_email: j.apply_email,
        posted_at: j.posted_at,
        closes_at: j.closes_at,
        cta_type: j.cta_type,
        cta_url: j.cta_url,
        hiring,
      }
    }
  }

  // Upcoming events this listing organizes — surfaced on business pages. Fail-soft:
  // if listing_details_event isn't migrated yet this stays empty.
  let organizerEvents: OrganizerEvent[] = []
  if (raw.entity_type !== 'event') {
    const nowIso = new Date().toISOString()
    const { data: evRows } = await soft(
      'organizer_events',
      sb
        .from('listing_details_event')
        .select('listing_id, starts_at, timezone, is_online, venue_name, city_text')
        .eq('organizer_listing_id', raw.id)
        .gte('starts_at', nowIso)
        .order('starts_at', { ascending: true })
        .limit(8)
    )
    const evList =
      (evRows as {
        listing_id: string
        starts_at: string
        timezone: string | null
        is_online: boolean
        venue_name: string | null
        city_text: string | null
      }[] | null) ?? []
    if (evList.length > 0) {
      const { data: evListings } = await soft(
        'organizer_event_pages',
        supabase
          .from('listings')
          .select('id, name, slug, entity_type, cities(slug)')
          .in(
            'id',
            evList.map((e) => e.listing_id)
          )
          .eq('status', 'published')
          .is('deleted_at', null)
      )
      const listingMap = new Map(
        (evListings ?? []).map((l) => [
          l.id,
          {
            name: l.name,
            url: buildEntityUrl(l.entity_type, (l.cities as { slug: string } | null)?.slug, l.slug),
          },
        ])
      )
      organizerEvents = evList
        .filter((e) => listingMap.has(e.listing_id))
        .map((e) => {
          const l = listingMap.get(e.listing_id)!
          return {
            id: e.listing_id,
            name: l.name,
            url: l.url,
            starts_at: e.starts_at,
            timezone: e.timezone,
            is_online: e.is_online,
            venue_name: e.venue_name,
            city_name: e.city_text,
          }
        })
        .slice(0, caps.events === null ? 5 : Math.min(5, caps.events))
    }
  }

  // Related cards — attach event start dates fail-soft so related event cards show a date.
  const related = mergeRelated(
    relatedLocalData as unknown as RawRow[] | null,
    relatedAnywhereData as unknown as RawRow[] | null
  ).map(toDiscoveryEntity)

  // The page's own levels and its related cards' in one fail-soft read, kept
  // out of LISTING_SELECT so a database without the level columns still
  // renders the page (lib/listings/levelRows.ts).
  const self: {
    id: string
    primary_level?: string
    extra_levels?: string[]
    open_to_partnerships?: boolean
  } = { id: raw.id }
  await attachLevels(sb, [self, ...related])
  const relatedEventIds = related.filter((e) => e.entity_type === 'event').map((e) => e.id)
  if (relatedEventIds.length > 0) {
    const { data: relEvRows } = await soft(
      'related_event_dates',
      sb
        .from('listing_details_event')
        .select('listing_id, starts_at, timezone')
        .in('listing_id', relatedEventIds)
    )
    const relStartMap = new Map(
      ((relEvRows as { listing_id: string; starts_at: string; timezone: string | null }[] | null) ?? []).map((r) => [
        r.listing_id,
        r,
      ])
    )
    for (const e of related) {
      if (e.entity_type !== 'event') continue
      e.event_starts_at = relStartMap.get(e.id)?.starts_at ?? null
      e.event_timezone = relStartMap.get(e.id)?.timezone ?? null
    }
  }

  // Which listing type the Featured badge was earned in (ticket 124). Only
  // asked for featured listings. Fail-soft: no row (seeded flag, or the table
  // isn't migrated yet) leaves the badge without its "among X" line.
  let featuredBucket: string | null = null
  if (raw.is_featured) {
    const { data: award } = await soft(
      'featured_award',
      sb
        .from('featured_awards')
        .select('bucket')
        .eq('listing_id', raw.id)
        .order('week_start', { ascending: false })
        .limit(1)
        .maybeSingle()
    )
    featuredBucket = (award as { bucket: string } | null)?.bucket ?? null
  }

  return {
    id: raw.id,
    slug: raw.slug,
    name: raw.name,
    tagline: raw.tagline ?? '',
    meta_title: raw.meta_title,
    meta_description: raw.meta_description,
    noindex: raw.noindex,
    entity_type: raw.entity_type as EntityPageData['entity_type'],
    location_type: raw.location_type as EntityPageData['location_type'],
    trust_tier: raw.trust_tier as EntityPageData['trust_tier'],
    tier: raw.tier as EntityPageData['tier'],
    ownership_label: raw.ownership_label as EntityPageData['ownership_label'],
    primary_level: self.primary_level,
    extra_levels: self.extra_levels,
    open_to_partnerships: self.open_to_partnerships,
    is_featured: raw.is_featured,
    featured_bucket: featuredBucket,
    is_sponsored: raw.is_sponsored,
    logo_path: raw.logo_path,
    // Beside the name in the hero, claimed pages only (ticket 185, lib/listings/logo.ts).
    logo: entityLogo(raw),
    cover_image_path: raw.cover_image_path,
    avg_rating: raw.avg_rating,
    review_count: raw.review_count,
    save_count: raw.save_count,
    owner_user_id: raw.owner_user_id,
    category: raw.categories ?? { name: 'General', slug: 'general' },
    city: cityData
      ? { name: cityData.name, slug: cityData.slug, state_abbr: cityData.states?.code ?? '' }
      : null,
    details,
    event,
    job,
    organizerEvents,
    attributes,
    links,
    faqs,
    // Capped to the plan the page has now, never only after a downgrade
    // (lib/listings/pageButtons.ts). Jobs and events keep one button.
    buttons:
      raw.entity_type === 'job' || raw.entity_type === 'event'
        ? []
        : resolvePageButtons(toExtraButtons(buttonData), raw.tier, det?.phone ?? null),
    // Live posts the plan allows, soonest ending first (lib/listings/happeningNow.ts).
    happeningNow: postsShowOn(raw.entity_type)
      ? shownPosts(toOwnerPosts(postData), raw.tier, new Date(nowIso)).shown.map((p) =>
          toPublicPost(p, resolveMediaPath)
        )
      : [],
    // Live deals on a Premium page, soonest ending first (lib/listings/deals.ts).
    deals: dealsShowOn(raw.entity_type)
      ? shownDeals(toOwnerDeals(dealData), raw.tier, new Date(nowIso)).shown.map(toPublicDeal)
      : [],
    // Delivery-app links and stores (lib/listings/whereSold.ts). Every plan.
    orderLinks: toOrderLinks(orderLinkData),
    findUsAt: toStockists(stockistData),
    shop,
    // Left out when empty, so a page without a team keeps its old shape.
    ...(team.length > 0 ? { team } : {}),
    ...(credentials.length > 0 ? { credentials } : {}),
    ...(documents.length > 0 ? { documents } : {}),
    ...(highlights.length > 0 ? { highlights } : {}),
    ...(hoursOverrides.length > 0 ? { hoursOverrides } : {}),
    // Left out when the form is off, the same way.
    ...(booking ? { booking } : {}),
    ...(locations.length > 0 ? { locations } : {}),
    service_area_description: raw.service_area_description?.trim() || null,
    related,
    images,
    reviews,
    reviewCriteria,
    reviewCriteriaAverages,
  }
}

/** Team members show on Growth and Premium business pages (ticket 107). */
function teamShowsOn(listing: { tier: string | null; entity_type: string }): boolean {
  if (listing.entity_type === 'job' || listing.entity_type === 'event') return false
  return canAccess(listing.tier, 'team_members')
}

/** Other locations show on Premium business pages (ticket 110). */
function locationsShowOn(listing: { tier: string | null; entity_type: string }): boolean {
  if (listing.entity_type === 'job' || listing.entity_type === 'event') return false
  return coversLocations(listing.tier)
}

/**
 * The group's other published pages. The page may be the primary or one of
 * its linked locations; either way the group is the primary plus its links.
 * Throws on a read error (the caller turns that into no list).
 */
async function loadLocations(sb: SupabaseClient, selfId: string): Promise<LocationLink[]> {
  const { data: mine, error } = await sb
    .from('listing_location_links')
    .select(LOCATION_LINK_COLUMNS)
    .or(`primary_listing_id.eq.${selfId},location_listing_id.eq.${selfId}`)
  if (error) throw error
  const own = toLocationLinkRows(mine)
  if (own.length === 0) return []

  const asLocation = own.find((l) => l.location_listing_id === selfId)
  let links = own
  if (asLocation) {
    const { data: group, error: groupError } = await sb
      .from('listing_location_links')
      .select(LOCATION_LINK_COLUMNS)
      .eq('primary_listing_id', asLocation.primary_listing_id)
    if (groupError) throw groupError
    links = toLocationLinkRows(group)
  }
  const primaryId = asLocation ? asLocation.primary_listing_id : selfId
  const order = [primaryId, ...links.map((l) => l.location_listing_id)]
  const others = order.filter((id) => id !== selfId)
  if (others.length === 0) return []

  const { data: rows, error: rowsError } = await sb
    .from('listings')
    .select(
      'id, slug, name, entity_type, cities!listings_city_id_fkey(name, slug), listing_details_business(address_line_1, city_text, lat, lng)'
    )
    .in('id', others)
    .eq('status', 'published')
    .is('deleted_at', null)
  if (rowsError) throw rowsError
  return toLocationLinks(selfId, order, (rows ?? []) as unknown as LocationListingRow[])
}

/** The booking form shows on Premium business pages with an owner, with the flag on (ticket 109). */
function bookingShowsOn(listing: {
  tier: string | null
  entity_type: string
  owner_user_id: string | null
}): boolean {
  if (listing.entity_type === 'job' || listing.entity_type === 'event') return false
  if (!listing.owner_user_id) return false
  return isFeatureEnabled('bookingRequests') && canAccess(listing.tier, 'booking_requests')
}

/** Happening now posts show on business pages, with the flag on. Jobs and events are dated already. */
function postsShowOn(entityType: string): boolean {
  return isFeatureEnabled('happeningNow') && entityType !== 'job' && entityType !== 'event'
}

/** Deals show on business pages, with the flag on. */
function dealsShowOn(entityType: string): boolean {
  return isFeatureEnabled('coupons') && entityType !== 'job' && entityType !== 'event'
}

/** Order links and stores show on business and creator pages, with the flag on. */
function whereSoldShowOn(entityType: string): boolean {
  return isFeatureEnabled('orderWhereSold') && entityType !== 'job' && entityType !== 'event'
}
