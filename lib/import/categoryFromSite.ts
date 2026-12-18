import { searchGuide, type GuideCategory } from '@/lib/categories/sorting-guide'
import { withoutCreatorCategories } from '@/lib/listings/creatorCategories'
import type { FoundProduct } from './products'

// =============================================================================
// Ticket 402: the import finds the category
// =============================================================================
// The words owners type to find their category ("Type what you do", ticket
// 313) also work on what their site says. Each product, each product type, the
// name, the About and each line of site text vote through searchGuide; the
// site's schema.org type adds a few. The top few go to the fill pass (397),
// which picks one. When the fill pass doesn't run, the leader is used only if
// it clearly leads. Pure and client-safe.
// =============================================================================

export const MAX_CATEGORY_CANDIDATES = 6
/** searchGuide's top three for one piece of text, weighted by rank. */
const RANK_WEIGHTS = [1, 0.5, 0.25] as const
const MAX_TEXT_LINES = 200

/** A store says what it sells in its product types, so they count most. */
const WEIGHT = { productType: 2, product: 1, name: 3, about: 2, line: 0.5, schemaType: 4 } as const

/**
 * schema.org types that name one of our categories. Broad types (LocalBusiness,
 * Store, Restaurant) say nothing about which, so they aren't here.
 */
export const SCHEMA_TYPE_CATEGORIES: Readonly<Record<string, readonly string[]>> = {
  CafeOrCoffeeShop: ['cafes-coffee'],
  Bakery: ['bakeries-pastry-shops'],
  IceCreamShop: ['ice-cream-desserts'],
  HairSalon: ['hair-salons'],
  NailSalon: ['nail-salons-spas'],
  Dentist: ['dentists'],
  ExerciseGym: ['fitness-studios'],
  Attorney: ['law-legal-services'],
  LegalService: ['law-legal-services'],
  AccountingService: ['accounting-tax-preparation'],
  AutoRepair: ['auto-repair-mechanics'],
  Florist: ['balloon-floral-design'],
  BookStore: ['bookstores'],
  ClothingStore: ['clothing-boutiques'],
  JewelryStore: ['accessories-jewelry'],
  GroceryStore: ['grocery-markets'],
  LiquorStore: ['wine-beer-spirits'],
  Winery: ['wine-beer-spirits'],
  Brewery: ['wine-beer-spirits'],
  Pharmacy: ['pharmacies'],
  VeterinaryCare: ['veterinary-care'],
  PetStore: ['pet-supplies-accessories'],
  Hotel: ['hotels-stays'],
  BedAndBreakfast: ['hotels-stays'],
  BikeStore: ['bike-shops'],
  TattooParlor: ['tattoo-piercing'],
  ChildCare: ['childcare-centers'],
  GardenStore: ['plant-shops-nurseries'],
}

export interface CategoryCandidate {
  id: string
  name: string
  slug: string
  score: number
}

export interface CategoryEvidence {
  name: string | null
  about: string | null
  siteText: string | null
  products: readonly FoundProduct[]
  schemaType: string | null
}

/**
 * Up to MAX_CATEGORY_CANDIDATES subcategories for what the site says, best
 * first. `categories` is the active tree; Creators are never offered. The
 * page's own category (`currentId`), when it can be filed on, is always among
 * them so the pick can keep it.
 */
export function rankCategories(
  evidence: CategoryEvidence,
  categories: readonly GuideCategory[],
  currentId: string | null = null
): CategoryCandidate[] {
  const pool = withoutCreatorCategories(categories)
  const scores = new Map<string, number>()
  const bump = (cat: GuideCategory, by: number) => scores.set(cat.id, (scores.get(cat.id) ?? 0) + by)
  const vote = (text: string | null | undefined, weight: number) => {
    if (!text || !text.trim()) return
    searchGuide(text, pool, RANK_WEIGHTS.length).forEach((cat, i) => bump(cat, weight * (RANK_WEIGHTS[i] ?? 0)))
  }

  const typeCounts = new Map<string, number>()
  for (const p of evidence.products) {
    vote(p.name, WEIGHT.product)
    if (p.type) typeCounts.set(p.type, (typeCounts.get(p.type) ?? 0) + 1)
  }
  for (const [type, count] of typeCounts) vote(type, WEIGHT.productType * count)

  vote(evidence.name, WEIGHT.name)
  vote(evidence.about, WEIGHT.about)
  const lines = (evidence.siteText ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('## '))
    .slice(0, MAX_TEXT_LINES)
  for (const line of lines) vote(line, WEIGHT.line)

  const bySlug = new Map(pool.map((c) => [c.slug, c]))
  for (const slug of SCHEMA_TYPE_CATEGORIES[evidence.schemaType ?? ''] ?? []) {
    const cat = bySlug.get(slug)
    if (cat?.parent_id) bump(cat, WEIGHT.schemaType)
  }

  const byId = new Map(pool.map((c) => [c.id, c]))
  const ranked: CategoryCandidate[] = [...scores.entries()]
    .map(([id, score]) => ({ cat: byId.get(id), score }))
    .filter((r): r is { cat: GuideCategory; score: number } => r.cat !== undefined && r.cat.parent_id !== null)
    .sort((a, b) => b.score - a.score || a.cat.name.localeCompare(b.cat.name))
    .slice(0, MAX_CATEGORY_CANDIDATES)
    .map(({ cat, score }) => ({ id: cat.id, name: cat.name, slug: cat.slug, score }))

  const current = currentId ? byId.get(currentId) : undefined
  if (current?.parent_id && !ranked.some((c) => c.id === current.id)) {
    if (ranked.length >= MAX_CATEGORY_CANDIDATES) ranked.pop()
    ranked.push({ id: current.id, name: current.name, slug: current.slug, score: 0 })
  }
  return ranked
}

/** The leader, when it leads by enough to use without the fill pass's pick. */
export function clearLeader(candidates: readonly CategoryCandidate[]): CategoryCandidate | null {
  const [top, next] = candidates
  if (!top || top.score < 3) return null
  return top.score >= 2 * (next?.score ?? 0) ? top : null
}
