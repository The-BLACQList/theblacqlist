/**
 * The /add-business quick start (ticket 126).
 *
 * One question at a time, then "Save my draft" writes the listing and opens the
 * finish page. This file holds the rules the screens follow, so they can be
 * tested without a browser:
 *
 *   - the step order
 *   - the "Not quite" layers on "Here's how we'd list you": one pick, two more,
 *     the 13 groups, then "Suggest a new category". A query that matches
 *     nothing starts at the groups, so the owner can never get stuck.
 *   - a page is saved on a subcategory, never a whole group: tapping a group
 *     opens its subcategories (ticket 314)
 *   - what is still missing when the owner taps "Save my draft" early
 *   - which step a server field error belongs to
 *   - when "What's your main role?" shows: only after a category that allows
 *     more than one level (lib/listings/levels.ts), so most owners skip it
 *
 * Creators use the same flow through `/add-business?as=creator` (ticket 132):
 * the same steps, worded for a person, a creator format in place of the
 * category guide, an optional city, and "I'm 18 or older" on the last step.
 * Every rule below that differs takes the `mode`.
 *
 * Rules only, no AI. Pure and client-safe.
 */

import { descriptionCharLimit } from '@/lib/stripe/features'
import {
  GUIDE_ANSWERS,
  type GuideAnswer,
  type GuideCategory,
  type GuidePick,
  type GuideWhereId,
  buildGuidePick,
  findAnswer,
  findWhere,
  searchGuide,
} from '@/lib/categories/sorting-guide'
import {
  isBusinessLevel,
  levelsForCategory,
  type BusinessLevel,
  type CategoryLevels,
} from '@/lib/listings/levels'

export const QUICK_STEPS = [
  'ownership',
  'name',
  'about',
  'fit',
  'role',
  'where',
  'cta',
  'tagline',
  'attest',
] as const

export type QuickStep = (typeof QUICK_STEPS)[number]

/** A guide category plus its level alignment (categories.default_level / allowed_levels). */
export type QuickCategory = GuideCategory & {
  default_level?: string | null
  allowed_levels?: readonly string[] | null
}

/** Who the quick start is for. `creator` comes from `?as=creator`. */
export type QuickStartMode = 'business' | 'creator'

export function quickStartMode(as: string | string[] | undefined): QuickStartMode {
  return as === 'creator' ? 'creator' : 'business'
}

export type FitChoice =
  /** `answerId` is the group the owner tapped, when they came through the groups. */
  | { kind: 'category'; categoryId: string; answerId?: string }
  | { kind: 'request'; parentId: string; proposedName: string; words: string }

export interface QuickStartAnswers {
  ownership: 'black_owned' | 'ally' | ''
  name: string
  about: string
  fit: FitChoice | null
  /** The owner's main role. Empty means "the category's default". */
  level: BusinessLevel | ''
  where: GuideWhereId | ''
  cityId: string
  /** Only when "My city isn't listed". */
  cityText: string
  stateText: string
  ctaType: string
  ctaUrl: string
  /** Empty means "use the first sentence of about". */
  tagline: string
  attested: boolean
  /** Creators only: "I'm 18 or older". */
  ageAttested: boolean
}

export const EMPTY_ANSWERS: QuickStartAnswers = {
  // Black-owned is the default; Ally is a quiet opt-in on step 1 (2026-10-16).
  ownership: 'black_owned',
  name: '',
  about: '',
  fit: null,
  level: '',
  where: '',
  cityId: '',
  cityText: '',
  stateText: '',
  ctaType: '',
  ctaUrl: '',
  tagline: '',
  attested: false,
  ageAttested: false,
}

export const ABOUT_MIN = 15
export const NAME_MIN = 2
export const NAME_MAX = 120
export const TAGLINE_MIN = 5
export const TAGLINE_MAX = 120
export const REQUEST_NAME_MIN = 2
export const REQUEST_NAME_MAX = 60
export const REQUEST_WORDS_MAX = 500

/** Every new listing starts on Free, so the about box uses Free's limit. */
export function aboutMax(): number {
  return descriptionCharLimit('free') ?? 2000
}

// ── The main button ────────────────────────────────────────────────────────

export type QuickCtaInput = 'url' | 'tel' | 'email'

export interface QuickCta {
  value: 'book' | 'order' | 'call' | 'visit' | 'email' | 'subscribe' | 'inquire'
  label: string
  /** What the button says on the live page. */
  buttonLabel: string
  /** Saved as cta_label_override when the type's own label would read wrong. */
  labelOverride?: string
  input: QuickCtaInput
  inputLabel: string
  placeholder: string
}

export const QUICK_CTAS: readonly QuickCta[] = [
  {
    value: 'book',
    label: 'Book an Appointment',
    buttonLabel: 'Book Now',
    input: 'url',
    inputLabel: 'Booking Link',
    placeholder: 'https://cal.com/yourbusiness',
  },
  {
    value: 'order',
    label: 'Order Online',
    buttonLabel: 'Order Online',
    input: 'url',
    inputLabel: 'Order Link',
    placeholder: 'https://yourbusiness.com/order',
  },
  {
    value: 'call',
    label: 'Call',
    buttonLabel: 'Call Us',
    input: 'tel',
    inputLabel: 'Phone Number',
    placeholder: '(404) 555-0100',
  },
  {
    value: 'visit',
    label: 'Visit or Get Directions',
    buttonLabel: 'Get Directions',
    input: 'url',
    inputLabel: 'Directions Link',
    placeholder: 'https://maps.google.com/?q=...',
  },
  {
    // A new page's inbox starts closed, so the quick start offers email; the
    // owner can switch to "Message us" once they open the inbox.
    value: 'email',
    label: 'Email',
    buttonLabel: 'Email Us',
    input: 'email',
    inputLabel: 'Email Address',
    placeholder: 'hello@yourbusiness.com',
  },
]

// Creator buttons reuse existing CTA types with a person-worded label, so the
// live page, the finish view and the CTA editor all read them without changes.
export const CREATOR_CTAS: readonly QuickCta[] = [
  {
    value: 'email',
    label: 'Email',
    buttonLabel: 'Email Me',
    labelOverride: 'Email Me',
    input: 'email',
    inputLabel: 'Email Address',
    placeholder: 'hello@yourname.com',
  },
  {
    value: 'subscribe',
    label: 'Follow',
    buttonLabel: 'Follow Me',
    labelOverride: 'Follow Me',
    input: 'url',
    inputLabel: 'Link to the Profile You Want People to Follow',
    placeholder: 'https://www.instagram.com/yourname',
  },
  {
    value: 'inquire',
    label: 'Work with Me',
    buttonLabel: 'Work with Me',
    labelOverride: 'Work with Me',
    input: 'url',
    inputLabel: 'Link to Your Rates, Media Kit or Booking Page',
    placeholder: 'https://yourname.com/work-with-me',
  },
]

export function ctasFor(mode: QuickStartMode): readonly QuickCta[] {
  return mode === 'creator' ? CREATOR_CTAS : QUICK_CTAS
}

export function findCta(value: string, mode: QuickStartMode = 'business'): QuickCta | undefined {
  return ctasFor(mode).find((c) => c.value === value)
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** The same checks createListingAction runs on cta_url. */
export function ctaValueProblem(
  ctaType: string,
  value: string,
  mode: QuickStartMode = 'business'
): string | null {
  const v = value.trim()
  const cta = findCta(ctaType, mode)
  if (!cta) return 'Pick what the main button does.'
  if (!v) return `Add your ${cta.inputLabel.toLowerCase()}.`
  if (cta.input === 'email') return EMAIL_RE.test(v) ? null : 'Enter a valid email address.'
  if (cta.input === 'tel')
    return /\d{7,}/.test(v.replace(/\D/g, '')) ? null : 'Enter a phone number.'
  return /^https?:\/\//.test(v) ? null : 'Links start with https://'
}

// ── "Here's how we'd list you" ─────────────────────────────────────────────

export type FitLayer = 'best' | 'more' | 'groups' | 'suggest'

export interface FitOptions {
  best: GuideCategory | null
  /** Up to two more matches behind the first "Not quite". */
  more: GuideCategory[]
  /** The guide's 13 plain-language groups that have a category in the live tree. Always present. */
  groups: GuideAnswer[]
  /** Top-level categories, A to Z: the "closest group" choices for a new category. */
  parents: GuideCategory[]
}

export function fitQuery(a: Pick<QuickStartAnswers, 'name' | 'about'>): string {
  return `${a.name} ${a.about}`.trim()
}

export function fitOptions(query: string, categories: readonly GuideCategory[]): FitOptions {
  const matches = searchGuide(query, categories, 3)
  const slugs = new Set(categories.map((c) => c.slug))
  const groups = GUIDE_ANSWERS.filter((a) => a.candidates.some((cand) => slugs.has(cand.slug)))
  const parents = categories
    .filter((c) => c.parent_id === null)
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name))
  return { best: matches[0] ?? null, more: matches.slice(1, 3), groups, parents }
}

export function firstFitLayer(options: FitOptions): FitLayer {
  return options.best ? 'best' : 'groups'
}

/** Where "Not quite" goes from each layer. */
export function nextFitLayer(layer: FitLayer, options: FitOptions): FitLayer {
  if (layer === 'best') return options.more.length > 0 ? 'more' : 'groups'
  if (layer === 'more') return 'groups'
  return 'suggest'
}

/** The top-level group a category sits under (itself when it is one). */
export function groupOf(
  categoryId: string,
  categories: readonly GuideCategory[]
): GuideCategory | undefined {
  const cat = categories.find((c) => c.id === categoryId)
  if (!cat) return undefined
  if (!cat.parent_id) return cat
  return categories.find((c) => c.id === cat.parent_id) ?? cat
}

/** A group's own subcategories, A to Z. */
export function subcategoriesOf(
  groupId: string,
  categories: readonly GuideCategory[]
): GuideCategory[] {
  return categories
    .filter((c) => c.parent_id === groupId)
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }))
}

export type FitPick =
  | { kind: 'save'; category: GuideCategory }
  | { kind: 'open'; group: GuideCategory; children: GuideCategory[] }

/**
 * What a tap on a category does (ticket 314). A subcategory is saved. A whole
 * group is never saved: it opens its subcategories so the owner picks the
 * closest one inside it, or suggests a new category there.
 */
export function resolveFitPick(cat: GuideCategory, categories: readonly GuideCategory[]): FitPick {
  if (cat.parent_id !== null) return { kind: 'save', category: cat }
  return { kind: 'open', group: cat, children: subcategoriesOf(cat.id, categories) }
}

/**
 * The category the listing is saved under: always a subcategory, except a
 * request, which waits under its group until the team decides (ticket 314).
 */
export function fitCategoryId(fit: FitChoice | null): string {
  if (!fit) return ''
  return fit.kind === 'category' ? fit.categoryId : fit.parentId
}

/**
 * The group a new category request starts under: the best match's group, else
 * the first category of the group the owner tapped, else none.
 */
export function defaultRequestParent(
  options: FitOptions,
  categories: readonly GuideCategory[],
  answerId?: string
): string {
  if (options.best) return groupOf(options.best.id, categories)?.id ?? ''
  const answer = findAnswer(answerId)
  const bySlug = new Map(categories.map((c) => [c.slug, c]))
  for (const cand of answer?.candidates ?? []) {
    const cat = bySlug.get(cand.slug)
    if (cat) return groupOf(cat.id, categories)?.id ?? ''
  }
  return ''
}

/** Listing type, category and "why" line for the current answers. */
export function pickFor(
  a: QuickStartAnswers,
  categories: readonly GuideCategory[]
): GuidePick | null {
  const id = fitCategoryId(a.fit)
  const cat = categories.find((c) => c.id === id)
  if (!cat) return null
  const answer = a.fit?.kind === 'category' ? findAnswer(a.fit.answerId) : undefined
  return buildGuidePick(cat, categories, {
    answer,
    where: a.where || null,
    query: fitQuery(a),
  })
}

// ── "What's your main role?" ───────────────────────────────────────────────

/**
 * The levels the picked category allows, or null when there is nothing to ask:
 * no category yet, or a category that allows one level only. A new category
 * request uses its group, which is where the listing is saved.
 */
export function roleOptions(
  a: Pick<QuickStartAnswers, 'fit'>,
  categories: readonly QuickCategory[]
): CategoryLevels | null {
  const cat = categories.find((c) => c.id === fitCategoryId(a.fit))
  if (!cat) return null
  const levels = levelsForCategory(cat)
  return levels.allowed_levels.length > 1 ? levels : null
}

/**
 * The level that will be saved: the owner's pick when the category allows it,
 * else the category's default. A pick left over from an earlier category falls
 * back quietly instead of blocking the save.
 */
export function chosenLevel(
  a: Pick<QuickStartAnswers, 'fit' | 'level'>,
  categories: readonly QuickCategory[]
): BusinessLevel | null {
  const cat = categories.find((c) => c.id === fitCategoryId(a.fit))
  if (!cat) return null
  const levels = levelsForCategory(cat)
  return isBusinessLevel(a.level) && levels.allowed_levels.includes(a.level)
    ? a.level
    : levels.default_level
}

/** False for a step this owner never sees (today only "role"). */
export function stepApplies(
  step: QuickStep,
  a: Pick<QuickStartAnswers, 'fit'>,
  categories: readonly QuickCategory[]
): boolean {
  return step !== 'role' || roleOptions(a, categories) !== null
}

/** The steps this owner sees, in order. Drives Next, Back and "Step 3 of 8". */
export function visibleSteps(
  a: Pick<QuickStartAnswers, 'fit'>,
  categories: readonly QuickCategory[]
): QuickStep[] {
  return QUICK_STEPS.filter((s) => stepApplies(s, a, categories))
}

/** The index in QUICK_STEPS of the next (dir 1) or previous (dir -1) step that applies. */
export function adjacentStepIndex(
  index: number,
  dir: 1 | -1,
  a: Pick<QuickStartAnswers, 'fit'>,
  categories: readonly QuickCategory[]
): number {
  let i = index + dir
  while (i > 0 && i < QUICK_STEPS.length - 1 && !stepApplies(QUICK_STEPS[i]!, a, categories))
    i += dir
  return Math.min(Math.max(i, 0), QUICK_STEPS.length - 1)
}

// ── What is still missing ──────────────────────────────────────────────────

export interface Missing {
  step: QuickStep
  /** The id of the input to focus. */
  fieldId: string
  reason: string
}

export const FIELD_IDS = {
  ownership: 'qs-ownership-toggle',
  name: 'qs-name',
  about: 'qs-about',
  fit: 'qs-fit',
  requestName: 'qs-request-name',
  role: 'qs-role',
  where: 'qs-where-visit',
  city: 'qs-city',
  cityText: 'qs-city-text',
  ctaType: 'qs-cta-book',
  ctaUrl: 'qs-cta-value',
  tagline: 'qs-tagline',
  attest: 'qs-attest',
  age: 'qs-age',
} as const

/** The first problem on one step, or null when the step is done. */
export function stepProblem(
  step: QuickStep,
  a: QuickStartAnswers,
  mode: QuickStartMode = 'business'
): Missing | null {
  const creator = mode === 'creator'
  switch (step) {
    case 'ownership':
      return a.ownership
        ? null
        : {
            step,
            fieldId: FIELD_IDS.ownership,
            reason: creator ? 'Confirm how you are listed.' : 'Confirm how your business is owned.',
          }
    case 'name': {
      const n = a.name.trim().length
      if (n < NAME_MIN)
        return {
          step,
          fieldId: FIELD_IDS.name,
          reason: creator ? 'Add the name people know you by.' : 'Add your business name.',
        }
      if (n > NAME_MAX)
        return { step, fieldId: FIELD_IDS.name, reason: `Keep the name to ${NAME_MAX} characters.` }
      return null
    }
    case 'about': {
      const n = a.about.trim().length
      if (n < ABOUT_MIN)
        return {
          step,
          fieldId: FIELD_IDS.about,
          reason: `Tell people what you do in at least ${ABOUT_MIN} characters.`,
        }
      if (n > aboutMax())
        return {
          step,
          fieldId: FIELD_IDS.about,
          reason: `Keep this to ${aboutMax()} characters. You can add more after a plan upgrade.`,
        }
      return null
    }
    case 'fit': {
      if (!a.fit)
        return {
          step,
          fieldId: FIELD_IDS.fit,
          reason: creator ? 'Pick what you make most.' : 'Pick where your page is listed.',
        }
      if (a.fit.kind === 'request') {
        if (!a.fit.parentId)
          return { step, fieldId: FIELD_IDS.fit, reason: 'Pick the closest group.' }
        const n = a.fit.proposedName.trim().length
        if (n < REQUEST_NAME_MIN || n > REQUEST_NAME_MAX)
          return {
            step,
            fieldId: FIELD_IDS.requestName,
            reason: `Name the new category in ${REQUEST_NAME_MIN} to ${REQUEST_NAME_MAX} characters.`,
          }
        if (a.fit.words.trim().length > REQUEST_WORDS_MAX)
          return {
            step,
            fieldId: FIELD_IDS.requestName,
            reason: `Keep your note to ${REQUEST_WORDS_MAX} characters.`,
          }
      }
      return null
    }
    case 'role':
      // Always answered: the category's default stands until the owner picks.
      return null
    case 'where':
      // A creator's city is optional. None means the page is listed as Online.
      if (creator) return null
      if (!a.where)
        return { step, fieldId: FIELD_IDS.where, reason: 'Pick where customers get what you do.' }
      if (a.where !== 'online' && !a.cityId && !a.cityText.trim())
        return {
          step,
          fieldId: a.cityText || a.stateText ? FIELD_IDS.cityText : FIELD_IDS.city,
          reason: 'Pick your city.',
        }
      return null
    case 'cta': {
      if (!findCta(a.ctaType, mode))
        return { step, fieldId: FIELD_IDS.ctaType, reason: 'Pick what the main button does.' }
      const problem = ctaValueProblem(a.ctaType, a.ctaUrl, mode)
      return problem ? { step, fieldId: FIELD_IDS.ctaUrl, reason: problem } : null
    }
    case 'tagline': {
      const n = a.tagline.trim().length
      if (n === 0) return null
      if (n < TAGLINE_MIN)
        return {
          step,
          fieldId: FIELD_IDS.tagline,
          reason: `Make it at least ${TAGLINE_MIN} characters, or leave it empty.`,
        }
      if (n > TAGLINE_MAX)
        return { step, fieldId: FIELD_IDS.tagline, reason: `Keep it to ${TAGLINE_MAX} characters.` }
      return null
    }
    case 'attest':
      if (!a.attested)
        return {
          step,
          fieldId: FIELD_IDS.attest,
          reason: creator
            ? 'Confirm this page is about you.'
            : 'Confirm you own or run this business.',
        }
      if (creator && !a.ageAttested)
        return { step, fieldId: FIELD_IDS.age, reason: 'Confirm you are 18 or older.' }
      return null
  }
}

/** The first missing item across every step, in step order. */
export function firstMissing(
  a: QuickStartAnswers,
  mode: QuickStartMode = 'business'
): Missing | null {
  for (const step of QUICK_STEPS) {
    const problem = stepProblem(step, a, mode)
    if (problem) return problem
  }
  return null
}

/** Which step a createListingAction field error belongs to. */
export function stepForServerField(field: string): QuickStep | null {
  if (field === 'ownership_label') return 'ownership'
  if (field === 'name') return 'name'
  if (field === 'description' || field === 'founder_story') return 'about'
  if (field === 'tagline') return 'tagline'
  if (field === 'category_id' || field === 'entity_type' || field.startsWith('category_request'))
    return 'fit'
  if (field === 'primary_level') return 'role'
  if (field === 'location_type' || field === 'city_id') return 'where'
  if (field === 'cta_type' || field === 'cta_url' || field === 'phone') return 'cta'
  if (field === 'age_attested' || field === 'ownership_attested') return 'attest'
  return null
}

// ── The live page ──────────────────────────────────────────────────────────

/** "Atlanta, GA", "Online", or null while unknown. */
export function locationLabel(
  a: Pick<QuickStartAnswers, 'where' | 'cityId' | 'cityText' | 'stateText'>,
  cities: readonly { id: string; name: string; stateCode: string | null }[],
  mode: QuickStartMode = 'business'
): string | null {
  if (mode === 'business' && a.where === 'online') return 'Online'
  const city = cities.find((c) => c.id === a.cityId)
  if (city) return city.stateCode ? `${city.name}, ${city.stateCode}` : city.name
  const typed = a.cityText.trim()
  if (typed) return a.stateText.trim() ? `${typed}, ${a.stateText.trim()}` : typed
  return mode === 'creator' ? 'Online' : null
}

/**
 * A creator's work lives online wherever they are based, so a creator page is
 * always `virtual`. A city, when given, only places the page in that city's
 * listings and URL.
 */
export function whereLocationType(
  where: QuickStartAnswers['where'],
  mode: QuickStartMode = 'business'
): string {
  if (mode === 'creator') return 'virtual'
  return findWhere(where || null)?.locationType ?? ''
}
