// Rule-based page optimization checklist.
// Zero external calls — pure function over listing data fetched server-side.
// Used by the StrengthMeter on Edit content to compute a page score,
// and (with a tier) by the add-business finish page meter (ticket 126).

import { extraButtonLimit, photoLimit } from '@/lib/stripe/features'
import { CHAPTERS_MIN_PHOTOS, chaptersLayoutType } from '@/lib/entity-page/chapters-eligibility'
import { socialLinksAllowed } from '@/lib/stripe/planChecks'

export type ChecklistCategory = 'required' | 'recommended' | 'seo' | 'engagement'

export interface ChecklistItem {
  id: string
  label: string
  hint: string
  category: ChecklistCategory
  weight: number
  passed: boolean
}

export interface ChecklistResult {
  items: ChecklistItem[]
  score: number
  maxScore: number
  /** score / maxScore as a whole number, 0 to 100. */
  percent: number
  grade: 'strong' | 'good' | 'needs-work'
}

interface ListingFields {
  tagline: string | null
  meta_title: string | null
  meta_description: string | null
  /**
   * The cover is its own column, not the second row of media_attachments. This
   * item used to pass on `mediaCount >= 2`, so a listing with two gallery shots
   * and no cover scored the point — which made the one checklist row meant to
   * drive cover uploads unable to see whether a cover exists.
   */
  cover_image_path: string | null
  /**
   * The logo is its own column too (ticket 185). The logo item used to pass on
   * any gallery photo, so a page with one photo and no logo was told it had one.
   */
  logo_path: string | null
  /** Socials are free on creator pages (ticket 133), so they stay reachable on Free. */
  entity_type?: string | null
}

interface DetailsFields {
  description: string | null
  phone: string | null
  website_url: string | null
  social_instagram: string | null
  social_facebook: string | null
  social_tiktok: string | null
  social_youtube: string | null
  social_twitter: string | null
  social_linkedin: string | null
  cta_type: string | null
  /** The facts line (ticket 189): the year founded and the price band. */
  founded_year: number | null
  price_range: string | null
}

/**
 * What a creator page needs that a business page doesn't (ticket 132). Pass it
 * only for creator pages: hours and phone/website drop out, and a niche and a
 * sample post or video come in.
 */
export interface CreatorChecklistFacts {
  /** Niches picked from the creator-niche group. */
  nicheCount: number
  /** A page video, or a link to a post, episode or article. */
  hasSample: boolean
}

/**
 * Where the page is and what buttons it has (ticket 403). Pass it to score
 * "A Second Button" and "Where to Find Us"; omit it and the meter is as before.
 */
export interface PlaceAndButtons {
  /** listings.location_type: physical, hybrid, service_area, virtual, national, traveling. */
  locationType: string | null
  /** A street address that landed on the map (address_line_1 and lat/lng). */
  onMap: boolean
  /** The area a Comes to You business serves (service_area_description). */
  serviceArea: boolean
  /** Extra buttons the page shows within its plan (shownExtraButtons). */
  extraButtons: number
  /** The How Customers Find You card is on screen, so the area can be filled. */
  locationCardShown: boolean
}

/** Pages with a street address: the address must land on the map. */
const ADDRESS_TYPES = new Set(['physical', 'hybrid'])
/** No address and no area to give: picking how they operate is enough. */
const NO_ADDRESS_TYPES = new Set(['virtual', 'national', 'traveling'])
/** No door to open, so hours don't count (founder 2026-12-18). */
const NO_HOURS_TYPES = new Set(['virtual', 'national'])

const CREATOR_DROPS = new Set(['contact', 'hours', 'founded_year', 'price_range', 'where', 'service_area'])

export function computePageChecklist(
  listing: ListingFields,
  details: DetailsFields | null,
  mediaCount: number,
  serviceCount: number,
  hoursCount: number,
  /**
   * The listing's plan. When given, items the plan cannot reach are left out,
   * so a Free page can hit 100%: the gallery needs 4 photos (Free allows 1) and
   * social links need Starter. Omit it to score every item, as before.
   */
  tier?: string | null,
  creator?: CreatorChecklistFacts | null,
  page?: PlaceAndButtons | null
): ChecklistResult {
  const hasSocialLink = !!(
    details?.social_instagram ||
    details?.social_facebook ||
    details?.social_tiktok ||
    details?.social_youtube ||
    details?.social_twitter ||
    details?.social_linkedin
  )

  const descriptionLength = details?.description?.trim().length ?? 0

  const baseItems: ChecklistItem[] = [
    {
      id: 'tagline',
      label: 'Tagline added',
      hint: "Add a short tagline under your business name. It's the first thing visitors read.",
      category: 'required',
      weight: 8,
      passed: !!listing.tagline?.trim(),
    },
    {
      id: 'description',
      label: 'Business description (100+ characters)',
      hint: 'Write at least a short paragraph describing your business, what you offer, and what makes you unique.',
      category: 'required',
      weight: 12,
      passed: descriptionLength >= 100,
    },
    {
      id: 'logo',
      label: 'Logo uploaded',
      hint: 'Upload your logo. It shows beside your business name at the top of your page and on the map.',
      category: 'required',
      weight: 10,
      passed: !!listing.logo_path?.trim(),
    },
    {
      id: 'cover',
      label: 'Cover image uploaded',
      hint: 'Add a banner photo: a landscape photo, best 2400 × 1200 (at least 1920 × 960px), with the main subject in the middle. Without one your page shows a brand tile instead of your business in search results and collections.',
      category: 'recommended',
      weight: 8,
      passed: !!listing.cover_image_path?.trim(),
    },
    {
      id: 'gallery',
      label: `${CHAPTERS_MIN_PHOTOS} gallery photos added`,
      // Ticket 233: matches the full page's rule, so a complete meter never
      // leaves a Storefront page on the old layout for want of a photo.
      hint: chaptersLayoutType(listing.entity_type)
        ? `Add at least ${CHAPTERS_MIN_PHOTOS} gallery photos. With a banner photo and a description, they turn on the full page layout.`
        : `Add at least ${CHAPTERS_MIN_PHOTOS} gallery photos. Photos of your space, products, or work build trust.`,
      category: 'recommended',
      weight: 6,
      passed: mediaCount >= CHAPTERS_MIN_PHOTOS,
    },
    {
      id: 'cta',
      label: 'CTA (call to action) configured',
      hint: 'Set a primary CTA so visitors know exactly how to reach or book you.',
      category: 'recommended',
      weight: 10,
      passed: !!details?.cta_type,
    },
    {
      id: 'contact',
      label: 'Phone number or website URL present',
      hint: 'Add a phone number or website so customers can contact you directly.',
      category: 'recommended',
      weight: 8,
      passed: !!(details?.phone || details?.website_url),
    },
    {
      id: 'hours',
      label: 'Business hours set',
      hint: "Add your hours so customers know when you're open. Missing hours are a top reason people leave without contacting you.",
      category: 'recommended',
      weight: 8,
      passed: hoursCount > 0,
    },
    {
      id: 'founded_year',
      label: 'Year founded added',
      hint: 'Add the year you started. "Est. 2014" under your name tells people you have been around.',
      category: 'recommended',
      weight: 4,
      passed: details?.founded_year != null,
    },
    {
      id: 'price_range',
      label: 'Price range set',
      hint: 'Pick a price range from $ to $$$$ so people know what to expect before they visit.',
      category: 'recommended',
      weight: 4,
      passed: !!details?.price_range,
    },
    {
      id: 'social',
      label: 'At least one social link added',
      hint: 'Connect your Instagram, Facebook, or other social accounts to help customers follow you.',
      category: 'engagement',
      weight: 6,
      passed: hasSocialLink,
    },
    {
      id: 'service',
      label: 'At least one service or offering listed',
      hint: 'Add your services or offerings so visitors see exactly what you provide.',
      category: 'engagement',
      weight: 8,
      passed: serviceCount > 0,
    },
    {
      id: 'meta_title',
      label: 'SEO title set',
      hint: 'Set a meta title to improve how your page appears in Google search results.',
      category: 'seo',
      weight: 8,
      passed: !!listing.meta_title?.trim(),
    },
    {
      id: 'meta_description',
      label: 'SEO description set',
      hint: "Set a meta description. It's the preview text that shows up under your page title in search results.",
      category: 'seo',
      weight: 8,
      passed: !!listing.meta_description?.trim(),
    },
  ]

  if (page) {
    // Beside their neighbours on the meter: the second button after the main
    // one, Where to Find Us after Phone or Website.
    for (const item of pageItems(page)) {
      const after = baseItems.findIndex((i) => i.id === (item.id === 'extra_button' ? 'cta' : 'contact'))
      baseItems.splice(after + 1, 0, item)
    }
  }
  const pageDrops = page && NO_HOURS_TYPES.has(page.locationType ?? '') ? new Set(['hours']) : null
  const kept = pageDrops ? baseItems.filter((i) => !pageDrops.has(i.id)) : baseItems
  const items = creator ? creatorItems(kept, creator) : kept
  const reachable =
    tier === undefined ? items : items.filter((i) => isReachable(i.id, tier, listing.entity_type))

  const maxScore = reachable.reduce((sum, item) => sum + item.weight, 0)
  const score = reachable.filter((i) => i.passed).reduce((sum, i) => sum + i.weight, 0)
  const percent = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0

  // Same cut points as the old 80 / 50 out of 108, as shares, so a plan with
  // fewer items is graded on the same curve.
  const share = maxScore > 0 ? score / maxScore : 0
  const grade: ChecklistResult['grade'] =
    share >= 0.74 ? 'strong' : share >= 0.46 ? 'good' : 'needs-work'

  return { items: reachable, score, maxScore, percent, grade }
}

/**
 * Ticket 403. "Where to Find Us" fits how the business operates: a storefront
 * needs its address on the map, Comes to You needs the area it serves (only
 * when that card is on screen), and Online Only, Ships Nationwide and Mobile /
 * Pop-Up pass on the answer alone. Two ids, because the two jump to different cards.
 */
function pageItems(page: PlaceAndButtons): ChecklistItem[] {
  const items: ChecklistItem[] = [
    {
      id: 'extra_button',
      label: 'A second button added',
      hint: 'Add a second button, like Order Online or Book, so people have another way to act.',
      category: 'engagement',
      weight: 6,
      passed: page.extraButtons > 0,
    },
  ]
  const type = page.locationType ?? 'physical'
  if (type === 'service_area') {
    if (page.locationCardShown) {
      items.push({
        id: 'service_area',
        label: 'Area you serve added',
        hint: 'Say the area you serve.',
        category: 'recommended',
        weight: 8,
        passed: page.serviceArea,
      })
    }
  } else {
    items.push({
      id: 'where',
      label: 'Address on the map',
      hint: 'Add your street address so you show on the map.',
      category: 'recommended',
      weight: 8,
      passed: NO_ADDRESS_TYPES.has(type) || (ADDRESS_TYPES.has(type) && page.onMap),
    })
  }
  return items
}

function creatorItems(base: ChecklistItem[], facts: CreatorChecklistFacts): ChecklistItem[] {
  const items = base
    .filter((i) => !CREATOR_DROPS.has(i.id))
    .map((i) => {
      if (i.id === 'description') {
        return {
          ...i,
          label: 'About you (100+ characters)',
          hint: 'Write a short paragraph about what you make, who it is for, and where people can find it.',
        }
      }
      if (i.id === 'logo') {
        return {
          ...i,
          label: 'Profile photo uploaded',
          hint: 'Upload a clear photo of you, or the image people know you by.',
        }
      }
      if (i.id === 'social') {
        return {
          ...i,
          category: 'recommended' as const,
          weight: 10,
          hint: 'Link the accounts you post on so people can follow you and businesses can see your work.',
        }
      }
      return i
    })

  items.push(
    {
      id: 'niche',
      label: 'At least one niche picked',
      hint: 'Pick up to 3 niches so people and businesses can find you by what you make.',
      category: 'required',
      weight: 8,
      passed: facts.nicheCount > 0,
    },
    {
      id: 'sample',
      label: 'A sample post or video',
      hint: 'Add a video, or a link to a post, episode or article, so people can see your work.',
      category: 'recommended',
      weight: 8,
      passed: facts.hasSample,
    }
  )
  return items
}

function isReachable(id: string, tier: string | null, entityType?: string | null): boolean {
  if (id === 'gallery') {
    const limit = photoLimit(tier)
    return limit === null || limit >= CHAPTERS_MIN_PHOTOS
  }
  if (id === 'social') return socialLinksAllowed(tier, entityType)
  if (id === 'extra_button') return extraButtonLimit(tier) > 0
  return true
}

export const CATEGORY_LABELS: Record<ChecklistCategory, string> = {
  required: 'Required',
  recommended: 'Recommended',
  seo: 'SEO',
  engagement: 'Engagement',
}

export const CATEGORY_ORDER: ChecklistCategory[] = ['required', 'recommended', 'seo', 'engagement']
