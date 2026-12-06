import type { EntityPageData } from '@/types'
import { canAccess } from '@/lib/stripe/features'

/**
 * Which listing pages get the chapters layout (ticket 231).
 *
 * Founder, 2026-11-18: a thin listing keeps today's page until it has enough
 * to fill the chapters. Enough means a cover photo, at least four gallery
 * photos and a story.
 *
 * Ticket 324 (founder, 2026-12-06): every business-shaped type gets it, not
 * just storefronts. The sections follow the category, so a professional or a
 * creative gets its own section names (lib/entity-page/category-sections.ts).
 * Events and jobs keep their own pages.
 *
 * Founder, 2026-11-21 (ticket 239): the layout is Starter and up, on every
 * page, including ones the platform added with plenty of photos. Free allows
 * 3 photos, so a Free owner meets the plan before the photo count.
 */

/** Types that keep their own page and never get chapters. */
const OWN_PAGE_TYPES = new Set(['event', 'job'])

/** Gallery photos a page needs before the chapters fill without gaps. */
export const CHAPTERS_MIN_PHOTOS = 4

/** Whether this listing type can get the chapters layout at all. */
export function chaptersLayoutType(entityType: string | null | undefined): boolean {
  return Boolean(entityType) && !OWN_PAGE_TYPES.has(entityType!)
}

/**
 * What a listing still lacks for the chapters layout, in the
 * owner's words (ticket 233), so the editor can say what turns the full page
 * on. Empty when nothing is missing; null when the type never gets it.
 * Mirrors `chaptersEligible`, so the two cannot drift.
 */
export function chaptersMissing(facts: {
  entityType: string | null | undefined
  hasCover: boolean
  photoCount: number
  hasStory: boolean
}): string[] | null {
  if (!chaptersLayoutType(facts.entityType)) return null
  const out: string[] = []
  if (!facts.hasCover) out.push('a banner photo')
  const short = CHAPTERS_MIN_PHOTOS - facts.photoCount
  if (short > 0) out.push(`${short} more gallery ${short === 1 ? 'photo' : 'photos'}`)
  if (!facts.hasStory) out.push('a description')
  return out
}

/** Whether this plan includes the full page layout (ticket 239). */
export function chaptersPlanAllows(tier: string | null | undefined): boolean {
  return canAccess(tier ?? null, 'chapters_layout')
}

export function chaptersEligible(
  entity: Pick<EntityPageData, 'entity_type' | 'tier' | 'cover_image_path' | 'images' | 'details'>
): boolean {
  if (!chaptersLayoutType(entity.entity_type)) return false
  if (!chaptersPlanAllows(entity.tier)) return false
  if (!entity.cover_image_path?.trim()) return false
  if (entity.images.length < CHAPTERS_MIN_PHOTOS) return false
  return Boolean(entity.details.description?.trim())
}

/**
 * Whether this request asked for the chapters layout, before eligibility.
 *
 * - `?layout=stack` always forces today's page, everywhere.
 * - With FEATURE_LISTING_CHAPTERS on, chapters are the default.
 * - Off production (a Preview or local dev), `?layout=chapters` opts one
 *   request in, so the founder can review real pages without an env change.
 * - On production with the flag off, the query is ignored.
 */
export function chaptersRequested({
  flagOn,
  production,
  layout,
}: {
  flagOn: boolean
  production: boolean
  layout: string | string[] | undefined
}): boolean {
  const value = Array.isArray(layout) ? layout[0] : layout
  if (value === 'stack') return false
  if (flagOn) return true
  return !production && value === 'chapters'
}
