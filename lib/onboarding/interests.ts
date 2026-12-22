import { z } from 'zod'

// The categories a supporter can pick during onboarding. Every slug is a real
// top-level row in the `categories` table (supabase/seed.sql), so each one is a
// valid /discover?category= value. Keep this list to top-level categories only.
export const ONBOARDING_INTERESTS = [
  { slug: 'food-dining', label: 'Food & Dining' },
  { slug: 'beauty-grooming', label: 'Beauty & Grooming' },
  { slug: 'fashion-apparel', label: 'Fashion & Apparel' },
  { slug: 'wellness-health', label: 'Wellness & Health' },
  { slug: 'professional-services', label: 'Professional Services' },
  { slug: 'creative-media', label: 'Creative & Media' },
  { slug: 'events-entertainment', label: 'Event Services & Entertainment' },
  { slug: 'technology', label: 'Technology' },
  { slug: 'education-tutoring', label: 'Education & Tutoring' },
  { slug: 'retail-gifts', label: 'Retail & Gifts' },
] as const

/** Ticket 444: offered wherever Personalized Discover is on, after the first ten. */
const MORE_INTERESTS = [
  { slug: 'arts-culture', label: 'Arts & Culture' },
  { slug: 'agriculture-sustainability', label: 'Agriculture & Sustainability' },
  { slug: 'home-living', label: 'Home & Living' },
  { slug: 'healthcare', label: 'Healthcare' },
  { slug: 'books-publishing', label: 'Books & Publishing' },
  { slug: 'legal-financial', label: 'Legal & Financial' },
] as const

export interface Interest {
  slug: string
  label: string
}

/**
 * Every interest that can be saved and read, whatever is switched on: a member
 * who picked a newer one must still be able to save after it's switched off.
 */
export const ALL_INTERESTS: readonly Interest[] = [...ONBOARDING_INTERESTS, ...MORE_INTERESTS]

/** The chips to offer. `more` is discoverForYouOn(). */
export function interestChoices(more: boolean): readonly Interest[] {
  return more ? ALL_INTERESTS : ONBOARDING_INTERESTS
}

export const INTERESTS_METADATA_KEY = 'interests'

const ALLOWED = new Set<string>(ALL_INTERESTS.map((i) => i.slug))
const LABELS = new Map<string, string>(ALL_INTERESTS.map((i) => [i.slug, i.label]))

const interestsSchema = z
  .array(z.string().refine((s) => ALLOWED.has(s)))
  .max(ALL_INTERESTS.length)

/** Strict: any unknown slug rejects the whole list. Used on the way in. */
export function parseInterests(raw: unknown): string[] | null {
  const parsed = interestsSchema.safeParse(raw)
  if (!parsed.success) return null
  return [...new Set(parsed.data)]
}

/** Lenient: drops unknown values. Used on the way out, where metadata is user-writable. */
export function readSavedInterests(raw: unknown, limit = 4): { slug: string; label: string }[] {
  if (!Array.isArray(raw)) return []
  const out: { slug: string; label: string }[] = []
  for (const value of raw) {
    if (typeof value !== 'string') continue
    const label = LABELS.get(value)
    if (!label || out.some((o) => o.slug === value)) continue
    out.push({ slug: value, label })
    if (out.length >= limit) break
  }
  return out
}

/** Tune Your Picks (387): turn one interest on or off, keeping the order they were picked in. */
export function toggleInterest(list: readonly string[], slug: string): string[] {
  return list.includes(slug) ? list.filter((s) => s !== slug) : [...list, slug]
}

/** "Food & Dining, Beauty & Grooming +2": the first two picked, then how many more. */
export function interestSummary(slugs: readonly string[]): string {
  const labels = slugs.flatMap((slug) => LABELS.get(slug) ?? [])
  if (labels.length === 0) return 'None Picked Yet'
  const shown = labels.slice(0, 2).join(', ')
  return labels.length > 2 ? `${shown} +${labels.length - 2}` : shown
}
