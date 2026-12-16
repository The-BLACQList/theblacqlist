// =============================================================================
// Restricted items: which products need the seller's attestation (ticket 222)
// =============================================================================
// docs/blacqlist/legal/marketplace/prohibited-and-restricted-items.md §2. A
// seller may list food, cosmetics, children's products and supplements only if
// they meet the conditions and confirm it on each product. The category comes
// from the product's department and type (ticket 211), so the seller is never
// asked to pick it twice.
// =============================================================================

import type { ProductDepartment } from '@/lib/marketplace/departments'

export const RESTRICTED_CATEGORIES = ['food', 'cosmetics', 'childrens', 'supplements'] as const
export type RestrictedCategory = (typeof RESTRICTED_CATEGORIES)[number]

/** A department is restricted as a whole unless a type below says otherwise. */
const BY_DEPARTMENT: Partial<Record<ProductDepartment, RestrictedCategory>> = {
  grocery_pantry: 'food',
  produce_meat_seafood: 'food',
  beauty_hair: 'cosmetics',
  kids_baby: 'childrens',
  // Shop sweep M9: the department is restricted, Personal Care as cosmetics.
  // Fitness gear (a yoga mat) is not a supplement, so it stays open; protein
  // and pre-workout are caught by the flag words below.
  health_wellness: 'supplements',
}

/** Types that set or clear the category inside their department. */
const BY_TYPE: Partial<Record<ProductDepartment, Record<string, RestrictedCategory | null>>> = {
  beauty_hair: { 'Tools & Accessories': null },
  clothing_shoes: { Kids: 'childrens' },
  health_wellness: { 'Vitamins & Supplements': 'supplements', 'Herbal & Tea': 'food', 'Personal Care': 'cosmetics', Fitness: null },
}

export function restrictedCategoryFor(
  department: ProductDepartment | null,
  productType: string | null
): RestrictedCategory | null {
  if (!department) return null
  const byType = productType ? BY_TYPE[department]?.[productType] : undefined
  if (byType !== undefined) return byType
  return BY_DEPARTMENT[department] ?? null
}

export const RESTRICTED_TITLES: Record<RestrictedCategory, string> = {
  food: 'Food',
  cosmetics: 'Cosmetics',
  childrens: "Children's Products",
  supplements: 'Supplements',
}

/** What the seller confirms, from the policy, in plain words. */
export const RESTRICTED_CONDITIONS: Record<RestrictedCategory, readonly string[]> = {
  food: [
    "I meet my state's cottage-food law, or I hold the food license or permit my state requires.",
    'If my state does not let me ship food across state lines, I will ship to my own state.',
    'Labels list ingredients and major allergens as state law and FDA rules require.',
    'Perishable food is packed and shipped to stay safe, and I am responsible if it spoils in transit.',
  ],
  cosmetics: [
    'I meet the Modernization of Cosmetics Regulation Act where it applies to me.',
    'Labels list ingredients and a US address or phone number for adverse event reports.',
    'I keep safety records and report serious adverse events as the law requires.',
    'I make no drug claims, such as "treats acne" or "regrows hair".',
  ],
  childrens: [
    "I have a Children's Product Certificate based on testing by a CPSC-accepted lab.",
    'The product and its packaging carry permanent tracking labels.',
    'Small parts, choking hazard warnings, lead and phthalate limits and other CPSC rules are met.',
    'I will share the certificate within 2 business days if asked.',
  ],
  supplements: [
    'I make no disease claims: this supplement does not diagnose, treat, cure or prevent a disease.',
    'Structure and function claims carry the FDA disclaimer and have been notified to the FDA.',
    'The label meets FDA supplement labelling rules.',
  ],
}

export const RESTRICTED_CONFIRM_LABEL = 'I Meet These Conditions'

// ─── Words that send a product to a person (shop sweep M9) ───────────────────
// prohibited-and-restricted-items.md bans weapons, drugs, tobacco and vapes,
// and restricts alcohol and supplements. A seller can put a CBD tincture under
// Home & Kitchen. These words in the name or description put the product in
// the review queue whatever its department. A hit is a reason to look, not a
// refusal: "butter knife" and "wine-scented candle" are fine.

const FLAG_WORDS: readonly [label: string, pattern: RegExp][] = [
  ['cbd', /\bcbd\b/i],
  ['thc', /\bthc\b|\bdelta[- ]?[89]\b/i],
  ['kratom', /\bkratom\b/i],
  ['supplement', /\bsupplements?\b|\bprotein powders?\b|\bpre-?workout\b|\bcreatine\b/i],
  ['vape', /\bvap(e|es|ing|or|ors)\b|\be-?liquids?\b|\bnicotine\b/i],
  ['alcohol', /\balcoholic\b|\bliquor\b|\bwhiske?y\b|\bvodka\b|\btequila\b|\brum\b|\bwines?\b|\bbeers?\b/i],
  ['hemp', /\bhemp\b/i],
  ['tobacco', /\btobacco\b|\bcigars?\b|\bcigarettes?\b|\bhookah\b/i],
  // Round 2 (2026-12-15): fresh food can't be sold. Its department is closed,
  // and these catch it listed somewhere else. Jerky and dried fish are fine.
  ['fresh food', /\braw milk\b|\b(fresh|raw|frozen) (meat|beef|pork|chicken|poultry|fish|seafood|shrimp|crab|eggs?)\b/i],
  ['knife', /\bknife\b|\bknives\b|\bswitchblades?\b/i],
  ['firearm', /\bfirearms?\b|\bhandguns?\b|\bshotguns?\b|\bpistols?\b|\brifles?\b/i],
  ['ammo', /\bammo\b|\bammunition\b/i],
]

/** The flag words found in a product's name and description, deduplicated. */
export function restrictedWordFlags(...texts: readonly (string | null | undefined)[]): string[] {
  const text = texts.filter(Boolean).join('\n')
  if (!text) return []
  return FLAG_WORDS.filter(([, pattern]) => pattern.test(text)).map(([label]) => label)
}
