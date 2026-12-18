import { computePageChecklist } from '@/lib/ai/checklist'
import { rowsOfKind, pairsFor, type ImportRow } from './ownerImport'

// =============================================================================
// Ticket 398: "Takes Your Page from 40% to 92%"
// =============================================================================
// Pure and client-safe. Scores the page as it would be after the ticked rows
// and picked photos come in, with the same checklist the strength meter uses.
// =============================================================================

/** The arguments the edit page passes to computePageChecklist. */
export type ChecklistArgs = Parameters<typeof computePageChecklist>

const LISTING_KEYS = new Set(['tagline', 'meta_title', 'meta_description'])
const DETAIL_KEYS = new Set([
  'description',
  'phone',
  'website_url',
  'social_instagram',
  'social_facebook',
  'social_tiktok',
  'social_youtube',
  'social_twitter',
  'social_linkedin',
  'price_range',
])

const EMPTY_DETAILS: NonNullable<ChecklistArgs[1]> = {
  description: null,
  phone: null,
  website_url: null,
  social_instagram: null,
  social_facebook: null,
  social_tiktok: null,
  social_youtube: null,
  social_twitter: null,
  social_linkedin: null,
  cta_type: null,
  founded_year: null,
  price_range: null,
}

export interface ImportPick {
  rows: readonly ImportRow[]
  ticked: ReadonlySet<string>
  /** Photos picked to come in. */
  photos: number
  /** A picked photo becomes the banner. */
  cover: boolean
}

/** The page's percent now and after the picks come in. */
export function importPercents(args: ChecklistArgs, pick: ImportPick): { before: number; after: number } {
  const [listing, details, mediaCount, serviceCount, hoursCount, tier, creator, place] = args
  const before = computePageChecklist(...args).percent

  const nextListing = { ...listing }
  const nextDetails = { ...EMPTY_DETAILS, ...(details ?? {}) }
  let hours = hoursCount
  let onMap = place?.onMap ?? false
  for (const [k, v] of pairsFor(pick.rows, pick.ticked)) {
    if (LISTING_KEYS.has(k)) (nextListing as Record<string, unknown>)[k] = v || null
    else if (DETAIL_KEYS.has(k)) (nextDetails as Record<string, unknown>)[k] = v || null
    else if (k === 'founded_year') nextDetails.founded_year = v ? Number(v) : null
    else if (k === 'hours' && v) hours = Math.max(hours, 1)
    // Ticket 403: saving an address geocodes it, so it counts as on the map.
    else if (k === 'address_line_1' && v) onMap = true
  }
  const button = rowsOfKind(pick.rows, pick.ticked, 'button')[0]
  if (button) nextDetails.cta_type = button.pairs.find(([k]) => k === 'cta_type')?.[1] ?? nextDetails.cta_type
  if (rowsOfKind(pick.rows, pick.ticked, 'logo').length > 0) nextListing.logo_path = nextListing.logo_path ?? 'imported'
  if (pick.cover) nextListing.cover_image_path = nextListing.cover_image_path ?? 'imported'

  const after = computePageChecklist(
    nextListing,
    nextDetails,
    mediaCount + pick.photos,
    serviceCount + rowsOfKind(pick.rows, pick.ticked, 'service').length,
    hours,
    tier,
    creator,
    place ? { ...place, onMap } : place
  ).percent
  return { before, after }
}
