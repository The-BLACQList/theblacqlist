// Search rescue for the grid (ticket 317).
//
// [Decision — founder, 2026-12-03] Best match first, and a search never ends
// thin when we can tell what was meant. The search as typed always runs first
// and its matches always lead. When it finds fewer than RESCUE_BELOW, two
// rescues may add more after them, never above them and never twice:
//
//   1. the understood form (ticket 254, lib/search/understand.ts): filler
//      out, word and intent families in
//   2. a category: a word that is a category's name or keyword, or one typo
//      away from it ("barbr" → Barber Shops), filters to that category with
//      the other words kept, then with none of them
//
// No database access here except through the `run` and `loadCategories`
// callbacks, so tests/search-rescue.test.ts pins the rules.

import type { ResolvedFacetParams } from '@/lib/listings/facets'
import {
  ASSIST_BELOW,
  matchCategories,
  meaningfulWords,
  type AssistCategory,
} from '@/lib/search/assist'
import { understandQuery } from '@/lib/search/understand'

/** The search as typed found fewer than this: try the rescues. */
export const RESCUE_BELOW = ASSIST_BELOW

/** What the grid tells the visitor when a rescue filled it. */
export interface Understood {
  /**
   * 'search': results for `words` follow. 'browse': only an identity phrase
   * was typed ("black owned"), so every business follows. 'category': the
   * results are from `category`.
   */
  mode: 'search' | 'browse' | 'category'
  words: string[]
  category?: { slug: string; name: string }
  /** How many matched the search as typed. They come first. */
  literalTotal: number
}

export interface IdPage {
  ids: string[]
  total: number
  error: boolean
}

export interface RescuePlan {
  params: ResolvedFacetParams
  understood: Omit<Understood, 'literalTotal'>
}

/** Whether the search as typed came back thin enough to rescue. */
export function needsRescue(resolved: ResolvedFacetParams, literal: IdPage): boolean {
  return !!resolved.p_q && !literal.error && literal.total < RESCUE_BELOW
}

/**
 * The category a word in the search names or misspells, or null. Only when
 * no category filter is already on: that pick was the visitor's own.
 */
export function rescueCategory(
  q: string,
  categories: readonly AssistCategory[]
): AssistCategory | null {
  const top = matchCategories(q, categories, undefined, 1)[0]
  return top && top.score >= 2 ? top.category : null
}

/** The words of `q` that are not about `category`: "barbr atlanta" → atlanta. */
export function wordsBesideCategory(q: string, category: AssistCategory): string[] {
  return meaningfulWords(q).filter((w) => matchCategories(w, [category]).length === 0)
}

/** The rescues to try, in order. Pure: categories are passed in. */
export function rescuePlans(
  resolved: ResolvedFacetParams,
  categories: readonly AssistCategory[] | null
): RescuePlan[] {
  const q = resolved.p_q
  if (!q) return []
  const plans: RescuePlan[] = []

  const u = understandQuery(q)
  if (u.mode === 'search' || u.mode === 'browse') {
    plans.push({
      params: { ...resolved, p_q: u.mode === 'search' ? u.tsQuery : null },
      understood: { mode: u.mode, words: u.words },
    })
  }

  const category = !resolved.p_category_id && categories ? rescueCategory(q, categories) : null
  if (category) {
    const understood = {
      mode: 'category' as const,
      words: meaningfulWords(q),
      category: { slug: category.slug, name: category.name },
    }
    const rest = wordsBesideCategory(q, category)
    const inCategory = { ...resolved, p_category_id: category.id }
    if (rest.length > 0) plans.push({ params: { ...inCategory, p_q: rest.join(' ') }, understood })
    plans.push({ params: { ...inCategory, p_q: null }, understood })
  }

  return plans
}

/** The lists joined in order, each id once. */
export function mergeIds(lists: readonly (readonly string[])[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const list of lists)
    for (const id of list)
      if (!seen.has(id)) {
        seen.add(id)
        out.push(id)
      }
  return out
}

export interface RescueResult {
  /** The page of ids: the typed matches first, then the rescue's. */
  ids: string[]
  total: number
  /** The params of the first rescue that added anything, for facet counts. */
  params: ResolvedFacetParams
  understood: Understood
}

/**
 * Runs the rescues after a thin search as typed. Null when none was needed
 * or none added anything: the caller keeps the search as typed.
 *
 * Every list is read from the top, long enough to fill the requested page
 * after the ids already shown, so page 2 continues page 1 exactly.
 */
export async function runRescue(args: {
  resolved: ResolvedFacetParams
  literal: IdPage
  limit: number
  offset: number
  run: (params: ResolvedFacetParams, limit: number, offset: number) => Promise<IdPage>
  loadCategories: () => Promise<readonly AssistCategory[] | null>
}): Promise<RescueResult | null> {
  const { resolved, literal, limit, offset, run } = args
  if (!needsRescue(resolved, literal)) return null

  // Page 1 already holds every typed match (fewer than three). A later page
  // does not, so read them again to know what to skip.
  let literalIds = literal.ids
  if (offset > 0 && literal.total > 0) {
    const again = await run(resolved, RESCUE_BELOW, 0)
    if (again.error) return null
    literalIds = again.ids
  }

  const categories = resolved.p_category_id ? null : await args.loadCategories()
  const plans = rescuePlans(resolved, categories)

  let merged = [...literalIds]
  let total = literal.total
  let first: RescuePlan | null = null
  for (const plan of plans) {
    if (total >= RESCUE_BELOW) break
    const found = await run(plan.params, offset + limit + merged.length, 0)
    if (found.error || found.total === 0) continue
    const before = merged.length
    merged = mergeIds([merged, found.ids])
    const added = merged.length - before
    if (added === 0) continue
    // The rows past what was read are assumed new: a typed match that also
    // came back from the rescue sits near its top, inside what was read.
    const duplicates = found.ids.length - added
    total = Math.max(merged.length, total + found.total - duplicates)
    first ??= plan
  }

  if (!first) return null
  return {
    ids: merged.slice(offset, offset + limit),
    total,
    params: first.params,
    understood: { ...first.understood, literalTotal: literal.total },
  }
}

/** The line above the grid when a rescue filled it. No remark on ownership (#299). */
export function understoodNoteText(u: Understood): string {
  const n = u.literalTotal
  const lead =
    n === 0
      ? 'Nothing matched every word'
      : `Only ${n} ${n === 1 ? 'business' : 'businesses'} matched every word`
  if (u.mode === 'browse') return n === 0 ? 'Showing every business.' : `${lead}, so every business follows.`
  if (u.mode === 'category' && u.category) {
    return n === 0
      ? `${lead}, so here are results in ${u.category.name}.`
      : `${lead}, so more in ${u.category.name} follow.`
  }
  const words = `“${u.words.join(' ')}”`
  return n === 0 ? `${lead}, so here are results for ${words}.` : `${lead}, so results for ${words} follow.`
}
