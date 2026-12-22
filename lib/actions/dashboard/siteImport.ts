'use server'

import { isFeatureEnabled } from '@/lib/env'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getOwnerSession } from '@/lib/dashboard/guard'
import { buildEntityUrl } from '@/lib/listings/url'
import { revalidateOwnerEditors } from '@/lib/dashboard/revalidateEditors'
import { MAX_PHOTOS_PER_IMPORT } from '@/lib/import/limits'
import * as Sentry from '@sentry/nextjs'
import { trackServerEvent } from '@/lib/analytics/server'
import { fillFoundCounts, importOutcome, importSurface, type ReadEnd } from '@/lib/import/importEvents'
import type { SiteFindings } from '@/lib/import/read-site'
import type { FoundButton } from '@/lib/import/bookingLinks'
import { loadOwnerNames } from '@/lib/ai/ownerName'
import { EMPTY_SITE_FILL, hasFillRows, withPrecedence, type SiteFill, type SiteFillService } from '@/lib/ai/siteFill'
import { newFoundServices } from '@/lib/import/fillRows'
import { generateSiteFill } from '@/lib/ai/siteFillRun'
import { clearLeader, rankCategories, type CategoryCandidate } from '@/lib/import/categoryFromSite'
import type { GuideCategory } from '@/lib/categories/sorting-guide'
import {
  importPhotosFor,
  readSiteFor,
  type PhotoFailure,
  type PhotoImportOutcome,
  type ReadFailure,
} from '@/lib/import/siteImportCore'

// =============================================================================
// "Import from my website" on the owner edit page (owner-experience round 2, C)
// =============================================================================
// For owners of the page, with no feature flag (the founder turned it on for
// owners, 2026-11-13; step 0 of /add-business stays behind FEATURE_SITE_IMPORT).
// Same reader, robots.txt rules and rate limits as step 0 (siteImportCore).
//
//   readMySiteAction         reads the site. Nothing is saved.
//   importMySitePhotosAction brings in the photos the owner ticked, as gallery
//                            photos, and makes one the cover when the page has
//                            none and the owner chose it.
//
// The text fields the owner ticks are saved by updateListingContentAction, the
// same action as the cards' own Save, so the same checks and plan limits apply.
//
// With FEATURE_IMPORT_FULL_FILL (tickets 396 and 397) the read also follows a
// few pages on the site and runs one AI fill pass over their text, on every
// plan, and the result carries `fill`: services, hours, questions and the rest
// as draft rows, plus the main button from the owner's booking link. Step 0 of
// /add-business reads the extra pages but has no page to fill yet.
// =============================================================================

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const NOT_FOUND = 'Page not found, or you can’t edit it.'
const SIGNED_OUT = 'Please sign in again.'

const READ_ERRORS: Record<ReadFailure, string> = {
  invalid: 'Check the web address. It should look like yoursite.com.',
  busy: 'You’ve tried this a few times. Please wait an hour and try again.',
  notFound: 'We couldn’t find that site. Check the address and try again.',
  slow: 'Your site took too long to answer. Please try again.',
  robots: 'Your site asks tools like ours not to read it, so we didn’t.',
  notHtml: 'That address isn’t a web page we can read. Try your home page.',
  nothing: 'We couldn’t find anything to bring in on that page. Try your home page or your About page.',
  failed: 'We couldn’t read that site. Please try again.',
}

const PHOTO_ERRORS: Record<PhotoFailure, string> = {
  rights: 'Confirm you own these photos or have permission to use them.',
  invalid: 'Something went wrong with those photos. Pick them again.',
  tooMany: `Pick up to ${MAX_PHOTOS_PER_IMPORT} photos at a time.`,
  busy: 'You’ve brought in a lot of photos in the last hour. Upload the rest instead.',
}

type Supabase = Awaited<ReturnType<typeof createClient>>

interface OwnedListing {
  id: string
  name: string
  slug: string
  status: string | null
  entity_type: string
  category_id: string | null
  cover_image_path: string | null
  logo_path: string | null
  cities: unknown
}

async function ownedListing(
  listingId: unknown
): Promise<{ ok: false; error: string } | { ok: true; supabase: Supabase; userId: string; listing: OwnedListing }> {
  const owner = await getOwnerSession()
  if (!owner) return { ok: false, error: SIGNED_OUT }
  if (typeof listingId !== 'string' || !UUID_RE.test(listingId)) return { ok: false, error: NOT_FOUND }

  const supabase = await createClient()
  const { data: listing } = await supabase
    .from('listings')
    .select('id, name, slug, status, entity_type, category_id, cover_image_path, logo_path, cities(slug)')
    .eq('id', listingId)
    .eq('owner_user_id', owner.user.id)
    .is('deleted_at', null)
    .maybeSingle()
  if (!listing) return { ok: false, error: NOT_FOUND }
  return { ok: true, supabase, userId: owner.user.id, listing: listing as OwnedListing }
}

export type ReadMySiteResult =
  | {
      ok: true
      findings: SiteFindings
      /** Ticket 397, behind FEATURE_IMPORT_FULL_FILL: draft rows, or null when there are none. */
      fill?: SiteFill | null
      /** Ticket 398: the sheet shows the full-fill rows (and the logo row). */
      fullFill?: true
    }
  | { ok: false; error: string }

/**
 * Ticket 402: the categories the site points to, best first. None for a
 * creator page (Creators pick their own) or when the tree can't be read.
 */
async function categoryCandidates(
  owned: { supabase: Supabase; listing: OwnedListing },
  findings: SiteFindings
): Promise<CategoryCandidate[]> {
  if (owned.listing.entity_type === 'creator') return []
  const { data, error } = await owned.supabase
    .from('categories')
    .select('id, name, slug, parent_id')
    .eq('is_active', true)
    .order('display_order')
  if (error || !data) return []
  return rankCategories(
    {
      name: owned.listing.name,
      about: findings.about,
      siteText: findings.siteText,
      products: findings.products ?? [],
      schemaType: findings.schemaType ?? null,
    },
    data as GuideCategory[],
    owned.listing.category_id
  )
}

/**
 * The fill pass for one read. Never fails the read: any refusal or error keeps
 * the rules-only rows (the main button, and a category that clearly leads),
 * and a fill with no rows is null. `withCategory` (ticket 402) also looks for
 * the page's category.
 */
async function fillFor(
  owned: { supabase: Supabase; userId: string; listing: OwnedListing },
  findings: SiteFindings,
  mainButton: FoundButton | null,
  withCategory = false
): Promise<SiteFill | null> {
  let fill: SiteFill = EMPTY_SITE_FILL
  let candidates: CategoryCandidate[] = []
  if (withCategory) {
    try {
      candidates = await categoryCandidates(owned, findings)
    } catch (err) {
      Sentry.captureException(err)
    }
  }
  if (findings.siteText) {
    try {
      const names = await loadOwnerNames(owned.userId)
      const run = await generateSiteFill({
        listingId: owned.listing.id,
        ownerId: owned.userId,
        ownerNames: names.ok ? names.names : null,
        context: {
          businessName: owned.listing.name,
          entityType: owned.listing.entity_type,
          siteText: findings.siteText,
          hasAbout: findings.about !== null,
          products: withCategory ? (findings.products ?? []) : [],
          categories: candidates.map((c) => ({ id: c.id, name: c.name })),
        },
      })
      if (run.ok) fill = run.fill
    } catch (err) {
      Sentry.captureException(err)
    }
  }
  const out = withPrecedence(fill, { hours: findings.hours, about: findings.about }, mainButton)
  if (!out.category) {
    const leader = clearLeader(candidates)
    if (leader) out.category = { id: leader.id, name: leader.name }
  }
  return hasFillRows(out) ? out : null
}

/**
 * Reads the owner's site for one of their pages. Nothing is saved. `surface`
 * says where the owner asked (ticket 390): the edit page, or the finish page
 * of a new page; anything else counts as the edit page.
 */
export async function readMySiteAction(input: {
  listingId: unknown
  url: unknown
  surface?: unknown
}): Promise<ReadMySiteResult> {
  const owned = await ownedListing(input?.listingId)
  if (!owned.ok) return { ok: false, error: owned.error }

  const track = (end: ReadEnd, found?: Record<string, number>) => {
    const outcome = importOutcome(importSurface(input?.surface, 'edit'), end)
    return trackServerEvent({
      ...outcome,
      // Ticket 398: how much of each kind the read found. Counts only.
      properties: found ? { ...outcome.properties, ...found } : outcome.properties,
      entity_type: 'listing',
      entity_id: owned.listing.id,
      user_id: owned.userId,
    })
  }

  const fullFill = isFeatureEnabled('importFullFill')
  let result: Awaited<ReturnType<typeof readSiteFor>>
  try {
    result = await readSiteFor(owned.userId, input?.url, { morePages: fullFill })
  } catch (err) {
    Sentry.captureException(err)
    track({ ok: false, reason: 'error' })
    return { ok: false, error: READ_ERRORS.failed }
  }
  if (!result.ok) {
    track({ ok: false, reason: result.reason })
    return { ok: false, error: READ_ERRORS[result.reason] }
  }
  if (!fullFill) {
    track({ ok: true })
    return { ok: true, findings: result.findings }
  }
  const fill = await fillFor(owned, result.findings, result.mainButton ?? null, true)
  track({ ok: true }, fillFoundCounts(fill))
  return { ok: true, findings: result.findings, fill, fullFill: true }
}

export type FindMyServicesResult =
  | { ok: true; host: string; services: SiteFillService[] }
  | { ok: false; reason: 'off' | 'no_site' | 'limited' | 'failed' }

function hostOf(url: string): string {
  try {
    return new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).host.replace(/^www\./, '')
  } catch {
    return url
  }
}

/**
 * Ticket 401: the Services card reads the page's own saved website for
 * services, so an owner whose site lists them never types them. Nothing is
 * saved here; the card adds the ones the owner keeps with addServiceAction.
 * Same reader, limits and fill pass as readMySiteAction. Behind
 * FEATURE_IMPORT_FULL_FILL, since the services come from the fill pass.
 */
export async function findMyServicesAction(input: { listingId: unknown }): Promise<FindMyServicesResult> {
  if (!isFeatureEnabled('importFullFill')) return { ok: false, reason: 'off' }
  const owned = await ownedListing(input?.listingId)
  if (!owned.ok) return { ok: false, reason: 'failed' }

  const [{ data: details }, { data: have }] = await Promise.all([
    owned.supabase
      .from('listing_details_business')
      .select('website_url')
      .eq('listing_id', owned.listing.id)
      .maybeSingle(),
    owned.supabase.from('services').select('name').eq('listing_id', owned.listing.id),
  ])
  const site = (details as { website_url: string | null } | null)?.website_url?.trim()
  if (!site) return { ok: false, reason: 'no_site' }

  const track = (end: ReadEnd, found?: Record<string, number>) => {
    const outcome = importOutcome('services', end)
    return trackServerEvent({
      ...outcome,
      properties: found ? { ...outcome.properties, ...found } : outcome.properties,
      entity_type: 'listing',
      entity_id: owned.listing.id,
      user_id: owned.userId,
    })
  }

  let result: Awaited<ReturnType<typeof readSiteFor>>
  try {
    result = await readSiteFor(owned.userId, site, { morePages: true })
  } catch (err) {
    Sentry.captureException(err)
    track({ ok: false, reason: 'error' })
    return { ok: false, reason: 'failed' }
  }
  if (!result.ok) {
    track({ ok: false, reason: result.reason })
    return { ok: false, reason: result.reason === 'busy' ? 'limited' : 'failed' }
  }
  const fill = await fillFor(owned, result.findings, result.mainButton ?? null)
  track({ ok: true }, fillFoundCounts(fill))
  const haveNames = ((have ?? []) as { name: string }[]).map((r) => r.name)
  return { ok: true, host: hostOf(site), services: newFoundServices(fill?.services ?? [], haveNames) }
}

export type ImportMyPhotosResult =
  | { ok: true; photos: PhotoImportOutcome[]; coverSet: boolean; logoSet: boolean }
  | { ok: false; error: string }

/**
 * Brings in the ticked photos as gallery photos. `coverUrl`, one of them, also
 * becomes the cover, but only on a page with no cover yet. `logoUrl` (ticket
 * 398) comes in as the logo, again only on a page with none: no media row, so
 * it never counts against the plan's photos.
 */
export async function importMySitePhotosAction(input: {
  listingId: unknown
  urls: unknown
  coverUrl?: unknown
  logoUrl?: unknown
  rightsConfirmed: unknown
}): Promise<ImportMyPhotosResult> {
  const owned = await ownedListing(input?.listingId)
  if (!owned.ok) return { ok: false, error: owned.error }
  const { supabase, userId, listing } = owned

  if (!Array.isArray(input.urls)) return { ok: false, error: PHOTO_ERRORS.invalid }
  const picks: { url: unknown; role: string }[] = input.urls.map((url) => ({ url, role: 'gallery' }))
  const wantLogo = typeof input.logoUrl === 'string' && !listing.logo_path
  if (wantLogo) picks.push({ url: input.logoUrl, role: 'logo' })

  const result = await importPhotosFor({
    supabase,
    userId,
    listingId: listing.id,
    picks,
    rightsConfirmed: input.rightsConfirmed,
  })
  if (!result.ok) return { ok: false, error: PHOTO_ERRORS[result.reason] }

  let coverSet = false
  const cover =
    !listing.cover_image_path && typeof input.coverUrl === 'string'
      ? result.photos.find((p) => p.ok && p.role === 'gallery' && p.url === input.coverUrl)
      : undefined
  if (cover?.ok) {
    const { error } = await supabase
      .from('listings')
      .update({ cover_image_path: cover.path })
      .eq('id', listing.id)
      .is('cover_image_path', null)
    coverSet = !error
  }

  let logoSet = false
  const logo = wantLogo ? result.photos.find((p) => p.ok && p.role === 'logo') : undefined
  if (logo?.ok) {
    const { error } = await supabase
      .from('listings')
      .update({ logo_path: logo.path })
      .eq('id', listing.id)
      .is('logo_path', null)
    logoSet = !error
  }

  if (result.photos.some((p) => p.ok)) {
    if (listing.status === 'published') {
      const citySlug = (listing.cities as { slug: string } | null)?.slug
      if (citySlug && listing.slug) revalidatePath(buildEntityUrl(listing.entity_type, citySlug, listing.slug))
    }
    revalidateOwnerEditors(listing.id)
  }

  return { ok: true, photos: result.photos, coverSet, logoSet }
}
