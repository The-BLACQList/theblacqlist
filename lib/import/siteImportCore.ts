import { headers } from 'next/headers'
import type { createClient } from '@/lib/supabase/server'
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit'
import { checkUrl, safeFetch, SafeFetchError } from '@/lib/import/safe-fetch'
import { MAX_PHOTOS_PER_IMPORT } from '@/lib/import/limits'
import { isAllowedByRobots } from '@/lib/import/robots'
import { decodeHtml, hasUsefulFindings, readSite, type SiteFindings } from '@/lib/import/read-site'
import { mergeFindings, pickMorePages, type MorePage } from '@/lib/import/morePages'
import { bookingButtonFrom, type FoundButton } from '@/lib/import/bookingLinks'
import {
  looksLikeShopify,
  parseProductsJson,
  PRODUCTS_MAX_BYTES,
  SHOPIFY_PRODUCTS_PATH,
  type FoundProduct,
} from '@/lib/import/products'
import { importRemoteImage, type ImportImageFailure } from '@/lib/media/importRemoteImage'
import type { ListingImageRole } from '@/lib/media/storeListingImage'

// =============================================================================
// Reading an owner's site and bringing in their photos (tickets 127 and part C)
// =============================================================================
// Server only. Shared by step 0 of /add-business (lib/actions/listings/
// siteImport.ts, behind FEATURE_SITE_IMPORT) and "Import from my website" on
// the edit page (lib/actions/dashboard/siteImport.ts, owners only). Each caller
// checks who is asking and words the failures for its own screen; this module
// does the work and the rate limits, and returns a reason code.
//
// robots.txt is honored for the page. The photos are not checked against it:
// the owner picked each one from their own site and confirmed they may use it.
// =============================================================================

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Windows stay at an hour or less (prune_rate_limit_counters).
const WINDOW_SECONDS = 60 * 60
const READS_PER_USER = 5
const READS_PER_IP = 15
const PHOTO_CALLS_PER_USER = 20

const ROBOTS_MAX_BYTES = 64 * 1024
const ROBOTS_TIMEOUT_MS = 4000

export type ReadFailure =
  | 'invalid'
  | 'busy'
  | 'notFound'
  | 'slow'
  | 'robots'
  | 'notHtml'
  | 'nothing'
  | 'failed'

export type ReadOutcome =
  | {
      ok: true
      findings: SiteFindings
      /**
       * With `morePages` (ticket 397): the owner's own booking, ordering or
       * shop link, home page first, for the main button. Absent otherwise.
       */
      mainButton?: FoundButton | null
    }
  | { ok: false; reason: ReadFailure }

export interface MorePageRead {
  kind: string
  findings: SiteFindings
  button: FoundButton | null
}

/**
 * "glowsalon.com" and "www.glowsalon.com/about" become full https addresses.
 * Another scheme ("ftp://...") is refused, not wrapped into "https://ftp://...",
 * and a host with no dot is not a public site.
 */
export function normalizeUrl(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed || trimmed.length > 2048 || /\s/.test(trimmed)) return null
  if (trimmed.includes('://') && !/^https?:\/\//i.test(trimmed)) return null
  const full = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
  try {
    if (!new URL(full).hostname.includes('.')) return null
  } catch {
    return null
  }
  return full
}

/**
 * robots.txt at `origin`, or null when there is none (RFC 9309: a missing file
 * allows everything). A site we cannot reach for robots.txt is treated as a
 * site we cannot read, so the caller reports it as slow or unreachable.
 */
async function robotsTxt(origin: string): Promise<string | null> {
  try {
    const res = await safeFetch(`${origin}/robots.txt`, {
      maxBytes: ROBOTS_MAX_BYTES,
      timeoutMs: ROBOTS_TIMEOUT_MS,
      accept: 'text/plain',
    })
    return res.body.toString('utf8')
  } catch (err) {
    if (err instanceof SafeFetchError && (err.code === 'not_found' || err.code === 'http_error')) {
      return null
    }
    // A robots.txt over the cap is not worth refusing the page over.
    if (err instanceof SafeFetchError && err.code === 'too_large') return null
    throw err
  }
}

// ── More pages (ticket 396) ─────────────────────────────────────────────────

/** The whole read, pasted page and the others, stays inside this. */
const READ_BUDGET_MS = 20_000
/** Not worth starting a page with less time than this left. */
const MIN_PAGE_MS = 1500
const PAGE_TIMEOUT_MS = 8000

function isHtml(contentType: string): boolean {
  return contentType === 'text/html' || contentType === 'application/xhtml+xml'
}

/**
 * Reads the pages `pickMorePages` chose, in parallel, inside the time left.
 * Each one answers to robots.txt; a page that fails, is blocked, isn't HTML or
 * lands on another site is left out. Never throws.
 */
export async function readMorePages(
  pages: readonly MorePage[],
  robots: string | null,
  deadline: number,
  now: () => number = Date.now,
): Promise<MorePageRead[]> {
  const read = await Promise.all(
    pages.map(async (p) => {
      const left = deadline - now()
      if (left < MIN_PAGE_MS) return null
      try {
        const url = checkUrl(p.url)
        if (robots !== null && !isAllowedByRobots(robots, url.pathname + url.search)) return null
        const res = await safeFetch(url.href, { timeoutMs: Math.min(PAGE_TIMEOUT_MS, left) })
        if (!isHtml(res.contentType)) return null
        if (new URL(res.url).origin !== url.origin) return null
        const html = decodeHtml(res.body)
        return { kind: p.kind, findings: readSite(html, res.url), button: bookingButtonFrom(html, res.url) }
      } catch {
        return null
      }
    }),
  )
  return read.filter((r): r is MorePageRead => r !== null)
}

/**
 * Ticket 402: a Shopify store's public product list, names and types only, for
 * its category. Answers to robots.txt and the time left. Never throws; empty
 * when the list can't be read.
 */
export async function readShopifyProducts(
  origin: string,
  robots: string | null,
  deadline: number,
  now: () => number = Date.now,
): Promise<FoundProduct[]> {
  const left = deadline - now()
  if (left < MIN_PAGE_MS) return []
  try {
    const url = checkUrl(`${origin}${SHOPIFY_PRODUCTS_PATH}`)
    if (robots !== null && !isAllowedByRobots(robots, url.pathname + url.search)) return []
    const res = await safeFetch(url.href, {
      timeoutMs: Math.min(PAGE_TIMEOUT_MS, left),
      maxBytes: PRODUCTS_MAX_BYTES,
      accept: 'application/json',
    })
    if (res.contentType !== 'application/json') return []
    if (new URL(res.url).origin !== url.origin) return []
    return parseProductsJson(res.body.toString('utf8'))
  } catch {
    return []
  }
}

function readFailureFor(err: unknown): ReadFailure {
  if (!(err instanceof SafeFetchError)) return 'failed'
  switch (err.code) {
    case 'invalid_url':
    case 'blocked_address':
      return 'invalid'
    case 'not_found':
      return 'notFound'
    case 'timeout':
      return 'slow'
    case 'robots_blocked':
      return 'robots'
    case 'unsupported_type':
      return 'notHtml'
    default:
      return 'failed'
  }
}

/**
 * Reads one public page, once, for a signed-in user. With `morePages` (ticket
 * 396, FEATURE_IMPORT_FULL_FILL) it also reads up to four pages on the same
 * site that say what they hold (services, menu, about, hours…). Nothing is saved.
 */
export async function readSiteFor(
  userId: string,
  rawUrl: unknown,
  options: { morePages?: boolean } = {},
): Promise<ReadOutcome> {
  const started = Date.now()
  const normalized = typeof rawUrl === 'string' ? normalizeUrl(rawUrl) : null
  if (!normalized) return { ok: false, reason: 'invalid' }

  let target: URL
  try {
    target = checkUrl(normalized)
  } catch {
    return { ok: false, reason: 'invalid' }
  }

  const ip = getClientIp(await headers())
  const [userOk, ipOk] = await Promise.all([
    checkRateLimit({ bucket: 'site_import', identifier: `read:${userId}`, limit: READS_PER_USER, windowSeconds: WINDOW_SECONDS }),
    checkRateLimit({ bucket: 'site_import', identifier: `read-ip:${ip}`, limit: READS_PER_IP, windowSeconds: WINDOW_SECONDS }),
  ])
  if (!userOk || !ipOk) return { ok: false, reason: 'busy' }

  try {
    const targetRobots = await robotsTxt(target.origin)
    if (targetRobots !== null && !isAllowedByRobots(targetRobots, target.pathname + target.search)) {
      return { ok: false, reason: 'robots' }
    }

    const page = await safeFetch(target.href)
    if (!isHtml(page.contentType)) {
      return { ok: false, reason: 'notHtml' }
    }

    // A redirect to another host (glowsalon.com to glowsalon.square.site)
    // answers to that host's robots.txt too.
    const landed = new URL(page.url)
    let landedRobots = targetRobots
    if (landed.origin !== target.origin) {
      landedRobots = await robotsTxt(landed.origin)
      if (landedRobots !== null && !isAllowedByRobots(landedRobots, landed.pathname + landed.search)) {
        return { ok: false, reason: 'robots' }
      }
    }

    const html = decodeHtml(page.body)
    let findings = readSite(html, page.url)
    if (!options.morePages) {
      if (!hasUsefulFindings(findings)) return { ok: false, reason: 'nothing' }
      return { ok: true, findings }
    }
    // A link page (Linktree and the like) often holds the booking link itself.
    let mainButton = bookingButtonFrom(html, page.url)
    if (!findings.isLinkInBio) {
      const deadline = started + READ_BUDGET_MS
      const [more, products] = await Promise.all([
        readMorePages(pickMorePages(html, page.url), landedRobots, deadline),
        looksLikeShopify(html) ? readShopifyProducts(landed.origin, landedRobots, deadline) : Promise.resolve([]),
      ])
      findings = mergeFindings(findings, more)
      if (products.length > 0) findings = { ...findings, products }
      mainButton ??= more.find((m) => m.button)?.button ?? null
    }
    if (!hasUsefulFindings(findings) && !mainButton) return { ok: false, reason: 'nothing' }
    return { ok: true, findings, mainButton }
  } catch (err) {
    console.error(
      JSON.stringify({
        level: 'warn',
        op: 'site_import_read',
        code: err instanceof SafeFetchError ? err.code : 'unexpected',
      })
    )
    return { ok: false, reason: readFailureFor(err) }
  }
}

// ── Photos ──────────────────────────────────────────────────────────────────

export interface PhotoPick {
  url: string
  role: ListingImageRole
}

export type PhotoImportOutcome =
  | { url: string; role: ListingImageRole; ok: true; path: string }
  | { url: string; role: ListingImageRole; ok: false; reason: ImportImageFailure | 'skipped'; message: string }

export type PhotoFailure = 'rights' | 'invalid' | 'tooMany' | 'busy'

export type PhotosOutcome = { ok: true; photos: PhotoImportOutcome[] } | { ok: false; reason: PhotoFailure }

const ROLES: ReadonlySet<string> = new Set(['logo', 'cover', 'gallery'])

function parsePicks(value: unknown): PhotoPick[] | null {
  if (!Array.isArray(value)) return null
  const picks: PhotoPick[] = []
  const seen = new Set<string>()
  for (const item of value) {
    if (!item || typeof item !== 'object') return null
    const { url, role } = item as Record<string, unknown>
    if (typeof url !== 'string' || typeof role !== 'string' || !ROLES.has(role)) return null
    if (url.length > 2048) return null
    // One logo and one cover; a photo picked twice comes in once.
    if (role !== 'gallery' && picks.some((p) => p.role === role)) return null
    const key = `${role}:${url}`
    if (seen.has(key)) continue
    seen.add(key)
    picks.push({ url, role: role as ListingImageRole })
  }
  return picks
}

/**
 * Brings in only the photos the owner picked, through the same path as an
 * upload (EXIF dropped, plan limit). The page's owner is checked again where
 * each photo is stored.
 */
export async function importPhotosFor(args: {
  supabase: Awaited<ReturnType<typeof createClient>>
  userId: string
  listingId: unknown
  picks: unknown
  rightsConfirmed: unknown
}): Promise<PhotosOutcome> {
  const { supabase, userId } = args
  if (args.rightsConfirmed !== true) return { ok: false, reason: 'rights' }

  const listingId = typeof args.listingId === 'string' ? args.listingId : ''
  const picks = parsePicks(args.picks)
  if (!UUID_RE.test(listingId) || !picks) return { ok: false, reason: 'invalid' }
  if (picks.length === 0) return { ok: true, photos: [] }
  if (picks.length > MAX_PHOTOS_PER_IMPORT) return { ok: false, reason: 'tooMany' }

  if (
    !(await checkRateLimit({
      bucket: 'site_import',
      identifier: `photos:${userId}`,
      limit: PHOTO_CALLS_PER_USER,
      windowSeconds: WINDOW_SECONDS,
    }))
  ) {
    return { ok: false, reason: 'busy' }
  }

  // One at a time, in the owner's order: the plan limit counts as it goes, and
  // a full plan or a refused page stops the rest rather than repeating itself.
  const photos: PhotoImportOutcome[] = []
  let stopped: { reason: ImportImageFailure; message: string } | null = null
  for (const pick of picks) {
    if (stopped && (stopped.reason === 'forbidden' || pick.role === 'gallery')) {
      photos.push({ ...pick, ok: false, reason: 'skipped', message: stopped.message })
      continue
    }

    try {
      checkUrl(pick.url)
    } catch {
      photos.push({ ...pick, ok: false, reason: 'unreachable', message: 'We could not get this photo from your site.' })
      continue
    }

    const result = await importRemoteImage({ supabase, userId, listingId, role: pick.role, url: pick.url })
    if (result.ok) {
      photos.push({ ...pick, ok: true, path: result.path })
    } else {
      photos.push({ ...pick, ok: false, reason: result.reason, message: result.message })
      if (result.reason === 'plan_limit' || result.reason === 'forbidden') stopped = result
    }
  }

  return { ok: true, photos }
}
