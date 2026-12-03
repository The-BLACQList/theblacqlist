/**
 * Re-filing audit and cuisine suggestions (ticket 315). Pure, no database.
 *
 * scripts/ops/suggest-subcategories.ts feeds it the rows from
 * scripts/ops/sql/refile-export.sql (or the launch corpus) and the category
 * tree from supabase/seed.sql, which ticket 313's migration makes equal to the
 * live tree. Every rule is word-based, the same scoring as ticket 170
 * (scoreChildren in subcategorySuggest.ts) and the same words
 * (lib/search/categoryKeywords.ts); there is no AI.
 *
 *   auditListing     where a listing's own words say it belongs, when that is
 *                    not where it is filed: every listing still on a group,
 *                    plus listings on the wrong subcategory, in any group.
 *   suggestCuisines  Cuisine values for a Food & Dining listing.
 *
 * Confidence is `high` only when a move is clear from the name or tagline,
 * backed by a second word, and well ahead of the next best place. The sheet
 * pre-fills APPLY for those rows only, so the founder reads the `low` ones.
 */

import { resolveCategorySlug, isRetiredCategorySlug } from '@/lib/categories/retired'
import { CREATOR_PARENT_SLUG } from '@/lib/listings/creatorCategories'
import { hasPhrase, scoreChildren, stemmed, type ScoredChild } from '@/lib/listings/subcategorySuggest'
import { CATEGORY_KEYWORDS } from '@/lib/search/categoryKeywords'
import type { AssistCategory } from '@/lib/search/assist'

// ─── Inputs ───────────────────────────────────────────────────────────────────

/** One row of scripts/ops/sql/refile-export.sql. */
export interface RefileExportRow {
  id: string
  name: string
  tagline: string | null
  description: string | null
  category_slug: string
  /** The group of category_slug on the exported database; null when filed on a group. */
  parent_slug: string | null
  entity_type: string
  status: string
  cuisine_slugs: string[]
}

export interface TreeCategory {
  id: string
  name: string
  slug: string
  parentSlug: string | null
  active: boolean
}

export type CategoryTree = ReadonlyMap<string, TreeCategory>

const SEED_ROW =
  /\('([0-9a-f-]{36})',\s*'((?:[^']|'')*)',\s*'([a-z0-9-]+)',\s*(NULL|'[0-9a-f-]{36}'),\s*(\d+),\s*(true|false)/g

/** The category rows of supabase/seed.sql, keyed by slug. */
export function parseSeedCategories(seedSql: string): Map<string, TreeCategory> {
  const raw = [...seedSql.matchAll(SEED_ROW)].map((m) => ({
    id: m[1] ?? '',
    name: (m[2] ?? '').replace(/''/g, "'"),
    slug: m[3] ?? '',
    parentId: m[4] === 'NULL' ? null : (m[4] ?? '').slice(1, -1),
    active: m[6] === 'true',
  }))
  const slugById = new Map(raw.map((c) => [c.id, c.slug]))
  return new Map(
    raw.map((c) => [
      c.slug,
      {
        id: c.id,
        name: c.name,
        slug: c.slug,
        parentSlug: c.parentId ? (slugById.get(c.parentId) ?? null) : null,
        active: c.active,
      },
    ])
  )
}

/**
 * The target tree: seed.sql, plus any category the export names that the seed
 * does not have (one an admin added from a category request). Those keep the
 * group the database gave them and are named by their slug.
 */
export function buildTree(seed: ReadonlyMap<string, TreeCategory>, rows: readonly RefileExportRow[]): CategoryTree {
  const tree = new Map(seed)
  for (const r of rows) {
    const slug = resolveCategorySlug(r.category_slug)
    if (tree.has(slug)) continue
    tree.set(slug, { id: '', name: slug, slug, parentSlug: r.parent_slug, active: true })
  }
  return tree
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

/**
 * Rows from an export file: the JSON `supabase db query` prints (an object
 * with `rows`), a bare array, or one JSON row per line. Anything that is not a
 * row with an id, a name and a category slug is an error, not a silent skip.
 */
export function readExportRows(text: string): RefileExportRow[] {
  const trimmed = text.trim()
  let raw: unknown[]
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    let parsed: unknown
    try {
      parsed = JSON.parse(trimmed)
    } catch {
      parsed = undefined
    }
    if (Array.isArray(parsed)) raw = parsed
    else if (isRecord(parsed) && Array.isArray(parsed.rows)) raw = parsed.rows
    else if (parsed === undefined) raw = trimmed.split('\n').filter(Boolean).map((l) => JSON.parse(l) as unknown)
    else throw new Error('Export file: expected a JSON array or an object with "rows".')
  } else {
    throw new Error('Export file: expected JSON.')
  }

  return raw.map((r, i) => {
    if (!isRecord(r) || typeof r.id !== 'string' || typeof r.name !== 'string' || typeof r.category_slug !== 'string') {
      throw new Error(`Export file: row ${i + 1} has no id, name or category_slug.`)
    }
    const str = (v: unknown) => (typeof v === 'string' ? v : null)
    const cuisines = Array.isArray(r.cuisine_slugs) ? r.cuisine_slugs.filter((s): s is string => typeof s === 'string') : []
    return {
      id: r.id,
      name: r.name,
      tagline: str(r.tagline),
      description: str(r.description),
      category_slug: r.category_slug,
      parent_slug: str(r.parent_slug),
      entity_type: str(r.entity_type) ?? '',
      status: str(r.status) ?? '',
      cuisine_slugs: cuisines,
    }
  })
}

// ─── Audit ────────────────────────────────────────────────────────────────────

export type Confidence = 'high' | 'low'

/** Where a move goes, from the listing's current place in the target tree. */
export type MoveKind = 'group-to-sub' | 'within-group' | 'cross-group'

export interface AuditResult {
  listing: RefileExportRow
  /** The listing's category once ticket 313's merges have run (a retired slug resolves to its kept one). */
  currentSlug: string
  /** currentSlug's name in the target tree. */
  currentName: string
  /** The group currentSlug sits in, or currentSlug itself for a group. */
  currentGroupSlug: string
  onGroup: boolean
  /** The retired slug the listing was on, when it was. */
  retiredFrom: string | null
  /** Null only for a listing on a group that no words placed. */
  suggested: TreeCategory | null
  kind: MoveKind
  matched: string[]
  confidence: Confidence
  note: string
}

interface Candidate extends ScoredChild {
  group: string
}

const toAssist = (c: TreeCategory): AssistCategory => ({ id: c.slug, name: c.name, slug: c.slug, parentId: c.parentSlug })

/** Active subcategories a listing of this type may be moved to. Creator pages stay among creator categories. */
function targets(tree: CategoryTree, entityType: string): TreeCategory[] {
  const creator = entityType === 'creator'
  return [...tree.values()].filter(
    (c) => c.active && c.parentSlug !== null && (c.parentSlug === CREATOR_PARENT_SLUG) === creator
  )
}

/**
 * Words that say who a business is or roughly what field it is in, not which
 * subcategory: "Black-owned" is not Car Services & Black Cars, a "family
 * vineyard" is not Portrait & Family Photography. Ticket 170 only looked
 * inside one group, where these did little harm; across every group they
 * move a farm to a salon. The audit ignores them.
 */
export const AUDIT_WEAK_TERMS: ReadonlySet<string> = new Set(
  [
    'black', 'afro', 'it', 'art', 'arts', 'event', 'events', 'business', 'community', 'care', 'health', 'wellness',
    'live', 'program', 'programs', 'men', 'women', 'family', 'urban', 'food', 'space', 'school', 'education',
    'service', 'services', 'home', 'studio', 'center', 'tech', 'technology', 'design', 'creative', 'culture',
    'cultural', 'product', 'products', 'kids', 'youth', 'group', 'support', 'local', 'new', 'brand', 'body',
    'music', 'african', 'glass',
  ].map(stemmed)
)

function rank(listing: RefileExportRow, cats: readonly TreeCategory[], keywords: Readonly<Record<string, readonly string[]>>): Candidate[] {
  return scoreChildren(listing, cats.map(toAssist), keywords)
    .map((s) => {
      const matched = s.matched.filter((t) => !AUDIT_WEAK_TERMS.has(t))
      const headMatched = s.headMatched.filter((t) => !AUDIT_WEAK_TERMS.has(t))
      const score = matched.reduce((n, t) => n + (headMatched.includes(t) ? 2 : 1), 0)
      return { ...s, matched, headMatched, score, group: s.child.parentId ?? '' }
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score || a.child.name.localeCompare(b.child.name))
}

const HIGH_MARGIN = 2

/**
 * Where this listing's own words say it belongs, when that is not where it
 * is filed. Returns null when it is filed fine (or no words decide).
 *
 * On a group: always a row. The best child of its own group, unless a child
 * of another group has a name/tagline hit and scores at least 2 more (or
 * simply more, when the own-group child has no name/tagline hit). No words
 * at all: a row with no suggestion, for a hand pick. AUDIT_WEAK_TERMS never
 * count.
 *
 * On a subcategory: a row only when another subcategory beats the current one
 * by at least 3 with a name/tagline hit, and the current one has no
 * name/tagline hit of its own.
 */
export function auditListing(
  listing: RefileExportRow,
  tree: CategoryTree,
  keywords: Readonly<Record<string, readonly string[]>> = CATEGORY_KEYWORDS
): AuditResult | null {
  const currentSlug = resolveCategorySlug(listing.category_slug)
  const retiredFrom = isRetiredCategorySlug(listing.category_slug) ? listing.category_slug : null
  const current = tree.get(currentSlug)
  const currentParent = current ? current.parentSlug : listing.parent_slug
  const onGroup = currentParent === null
  const currentGroupSlug = currentParent ?? currentSlug

  const ranked = rank(listing, targets(tree, listing.entity_type), keywords)
  const currentName = current?.name ?? currentSlug
  const base = { listing, currentSlug, currentName, currentGroupSlug, onGroup, retiredFrom }
  const notes: string[] = []
  if (retiredFrom) notes.push(`was on retired ${retiredFrom}`)
  if (listing.status !== 'published') notes.push(`status ${listing.status}`)

  if (onGroup) {
    const inGroup = ranked.filter((r) => r.group === currentGroupSlug)
    const bestIn = inGroup[0]
    const best = ranked[0]
    let pick: Candidate | undefined = bestIn
    const inScore = bestIn?.score ?? 0
    const inHead = (bestIn?.headMatched.length ?? 0) > 0
    if (
      best &&
      best.group !== currentGroupSlug &&
      best.headMatched.length > 0 &&
      (best.score >= inScore + 2 || (!inHead && best.score > inScore))
    ) {
      pick = best
    }
    if (!pick) {
      notes.push('no words matched: pick a subcategory by hand')
      return { ...base, suggested: null, kind: 'group-to-sub', matched: [], confidence: 'low', note: notes.join(' | ') }
    }
    const kind: MoveKind = pick.group === currentGroupSlug ? 'group-to-sub' : 'cross-group'
    const rivals = ranked.filter((r) => r.child.slug !== pick.child.slug)
    return finish(base, pick, rivals, kind, notes, tree)
  }

  const self = ranked.find((r) => r.child.slug === currentSlug)
  const selfScore = self?.score ?? 0
  const best = ranked.find((r) => r.child.slug !== currentSlug)
  if (!best || best.headMatched.length === 0 || (self?.headMatched.length ?? 0) > 0) return null
  if (best.score < selfScore + 3) return null
  const kind: MoveKind = best.group === currentGroupSlug ? 'within-group' : 'cross-group'
  const rivals = ranked.filter((r) => r.child.slug !== best.child.slug)
  if (selfScore > 0) notes.push(`current category matched too: ${self?.matched.join('; ')}`)
  return finish(base, best, rivals, kind, notes, tree, selfScore)
}

function finish(
  base: Pick<AuditResult, 'listing' | 'currentSlug' | 'currentName' | 'currentGroupSlug' | 'onGroup' | 'retiredFrom'>,
  pick: Candidate,
  rivals: readonly Candidate[],
  kind: MoveKind,
  notes: string[],
  tree: CategoryTree,
  selfScore = 0
): AuditResult {
  const runnerUp = rivals[0]
  const tied = runnerUp !== undefined && runnerUp.score === pick.score
  if (tied) notes.push(`tied with ${rivals.filter((r) => r.score === pick.score).map((r) => r.child.slug).join(', ')}`)
  else if (runnerUp && runnerUp.score > pick.score - HIGH_MARGIN) notes.push(`close: ${runnerUp.child.slug} (${runnerUp.matched.join('; ')})`)

  const high =
    !tied &&
    selfScore === 0 &&
    pick.headMatched.length > 0 &&
    pick.matched.length >= 2 &&
    pick.score - (runnerUp?.score ?? 0) >= HIGH_MARGIN

  return {
    ...base,
    suggested: tree.get(pick.child.slug) ?? null,
    kind,
    matched: pick.matched,
    confidence: high ? 'high' : 'low',
    note: notes.join(' | '),
  }
}

// ─── Cuisine ──────────────────────────────────────────────────────────────────

/** The Cuisine values from ticket 313's migration, in order. */
export const CUISINE_VALUES: ReadonlyArray<{ slug: string; name: string }> = [
  { slug: 'soul-food-southern', name: 'Soul Food & Southern' },
  { slug: 'caribbean', name: 'Caribbean' },
  { slug: 'west-african', name: 'West African' },
  { slug: 'east-african', name: 'East African' },
  { slug: 'cajun-creole', name: 'Cajun & Creole' },
  { slug: 'bbq-smokehouse', name: 'BBQ & Smokehouse' },
  { slug: 'seafood', name: 'Seafood' },
  { slug: 'vegan-plant-based', name: 'Vegan & Plant-Based' },
  { slug: 'breakfast-brunch', name: 'Breakfast & Brunch' },
  { slug: 'burgers-sandwiches', name: 'Burgers & Sandwiches' },
  { slug: 'chicken-wings', name: 'Chicken & Wings' },
  { slug: 'pizza', name: 'Pizza' },
  { slug: 'latin-afro-latin', name: 'Latin & Afro-Latin' },
  { slug: 'american', name: 'American' },
  { slug: 'fusion', name: 'Fusion' },
]

export const CUISINE_SLUGS: ReadonlySet<string> = new Set(CUISINE_VALUES.map((v) => v.slug))

/**
 * The words that point at each cuisine. Phrases match whole. No lone
 * "american" (every "African American-owned" would match) and no city names
 * ("New Orleans" is where a place is, not what it cooks).
 */
export const CUISINE_KEYWORDS: Readonly<Record<string, readonly string[]>> = {
  'soul-food-southern': [
    'soul food', 'southern', 'southern cooking', 'southern comfort', 'comfort food', 'collard greens', 'collards',
    'mac and cheese', 'cornbread', 'candied yams', 'smothered', 'chitlins', 'chitterlings', 'peach cobbler',
    'meat and three', 'oxtails and grits',
  ],
  caribbean: [
    'caribbean', 'jamaican', 'jerk', 'haitian', 'trinidadian', 'trini', 'bajan', 'barbadian', 'bahamian', 'guyanese',
    'west indian', 'roti', 'oxtail', 'curry goat', 'griot', 'ackee',
  ],
  'west-african': [
    'west african', 'nigerian', 'ghanaian', 'senegalese', 'liberian', 'ivorian', 'sierra leonean', 'cameroonian',
    'gambian', 'malian', 'togolese', 'jollof', 'fufu', 'suya', 'egusi', 'waakye', 'thieboudienne',
  ],
  'east-african': [
    'east african', 'ethiopian', 'eritrean', 'somali', 'kenyan', 'sudanese', 'ugandan', 'tanzanian', 'injera', 'tibs',
  ],
  'cajun-creole': [
    'cajun', 'creole', 'gumbo', 'jambalaya', 'po boy', 'po boys', 'poboy', 'etouffee', 'crawfish', 'boudin',
    'beignet', 'red beans and rice',
  ],
  'bbq-smokehouse': ['bbq', 'barbecue', 'barbeque', 'bar b q', 'smokehouse', 'smoked meat', 'smoked meats', 'brisket', 'ribs', 'pitmaster'],
  seafood: ['seafood', 'fish', 'crab', 'crab legs', 'shrimp', 'lobster', 'oyster', 'catfish', 'whiting', 'fish fry', 'seafood boil'],
  'vegan-plant-based': ['vegan', 'plant based', 'vegetarian', 'meatless'],
  'breakfast-brunch': ['breakfast', 'brunch', 'pancake', 'pancakes', 'waffle', 'waffles', 'chicken and waffles'],
  'burgers-sandwiches': ['burger', 'burgers', 'sandwich', 'sandwiches', 'cheesesteak', 'hoagie', 'hot dog', 'hot dogs', 'subs'],
  'chicken-wings': ['wings', 'chicken wings', 'fried chicken', 'hot chicken', 'chicken tenders', 'chicken and waffles'],
  pizza: ['pizza', 'pizzeria', 'calzone'],
  'latin-afro-latin': [
    'latin', 'latino', 'latina', 'latinx', 'afro latin', 'afro latino', 'afro latina', 'mexican', 'tacos', 'taco',
    'burrito', 'puerto rican', 'dominican', 'cuban', 'brazilian', 'colombian', 'salvadoran', 'pupusa', 'pupusas',
    'empanada', 'empanadas', 'honduran', 'garifuna', 'panamanian', 'venezuelan', 'arepa', 'arepas', 'peruvian', 'mofongo',
  ],
  american: [
    'american cuisine', 'american food', 'new american', 'classic american', 'all american', 'american classics',
    'diner', 'steakhouse', 'steak', 'steaks',
  ],
  fusion: ['fusion'],
}

export interface CuisineSuggestion {
  slug: string
  matched: string[]
  confidence: Confidence
}

// "African American-owned" says who owns a place, not what it cooks.
const OWNERSHIP_PHRASES = ['african american', 'afro american']

function strip(text: string): string {
  let out = ` ${text} `
  for (const p of OWNERSHIP_PHRASES) out = out.split(` ${stemmed(p)} `).join(' ')
  return out.trim()
}

/**
 * Cuisine values a Food & Dining listing's own words name, in the order of
 * CUISINE_VALUES. `high` when a word is in the name or tagline, or two
 * different words for it are in the description. Values the listing already
 * carries are left out.
 */
export function suggestCuisines(
  listing: Pick<RefileExportRow, 'name' | 'tagline' | 'description' | 'cuisine_slugs'>,
  keywords: Readonly<Record<string, readonly string[]>> = CUISINE_KEYWORDS
): CuisineSuggestion[] {
  const head = strip(stemmed(`${listing.name} ${listing.tagline ?? ''}`))
  const body = strip(stemmed(listing.description ?? ''))
  const have = new Set(listing.cuisine_slugs)
  const out: CuisineSuggestion[] = []
  for (const { slug } of CUISINE_VALUES) {
    if (have.has(slug)) continue
    const terms = [...new Set((keywords[slug] ?? []).map(stemmed).filter(Boolean))]
    const inHead = terms.filter((t) => hasPhrase(head, t))
    const inBody = terms.filter((t) => !inHead.includes(t) && hasPhrase(body, t))
    const all = [...inHead, ...inBody]
    // "crab legs" and "crab" are one hit, not two.
    const distinct = all.filter((t) => !all.some((o) => o !== t && hasPhrase(o, t)))
    if (distinct.length === 0) continue
    out.push({ slug, matched: distinct, confidence: inHead.length > 0 || distinct.length >= 2 ? 'high' : 'low' })
  }
  return out
}

/** True when the slug is Food & Dining or one of its subcategories, in the target tree. */
export function isFoodDining(slug: string, tree: CategoryTree): boolean {
  const resolved = resolveCategorySlug(slug)
  return resolved === 'food-dining' || tree.get(resolved)?.parentSlug === 'food-dining'
}
