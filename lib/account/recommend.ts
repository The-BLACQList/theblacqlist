// Ticket 362: Recommended for You also uses what a member picked at sign-up
// (onboarding interests) and their home city, not only the categories of
// businesses they saved. Behind FEATURE_ACCOUNT_HOME (ticket 379). Pure
// helpers, so the page stays a thin read.

export interface CategoryRow {
  id: string
  slug: string
  parent_id: string | null
}

/**
 * The category ids to recommend from: every saved business's category, plus
 * each picked interest (a top-level slug) and the categories under it.
 */
export function recommendCategoryIds(
  savedCategoryIds: string[],
  interestSlugs: string[],
  categories: CategoryRow[]
): string[] {
  const ids = new Set(savedCategoryIds)
  const tops = new Set(categories.filter((c) => interestSlugs.includes(c.slug)).map((c) => c.id))
  for (const c of categories) {
    if (tops.has(c.id) || (c.parent_id && tops.has(c.parent_id))) ids.add(c.id)
  }
  return [...ids]
}

/**
 * Businesses in the member's home city first, each group keeping the
 * most-saved order it came in. Then the first `limit`.
 */
export function homeCityFirst<T extends { city_id: string | null }>(
  rows: T[],
  homeCityId: string | null,
  limit: number
): T[] {
  if (!homeCityId) return rows.slice(0, limit)
  const near = rows.filter((r) => r.city_id === homeCityId)
  const rest = rows.filter((r) => r.city_id !== homeCityId)
  return [...near, ...rest].slice(0, limit)
}

/**
 * Ticket 473: a nationwide "most saved" read runs out of rows before it reaches
 * a member's own city, so the home city is read on its own as well. Joins the
 * two reads, each place once, home city first. When both reads take `limit`
 * rows, nothing that belongs in the first `limit` is missed.
 */
export function joinHomeCity<T extends { id: string; city_id: string | null }>(
  homeRows: T[],
  everywhere: T[],
  homeCityId: string | null,
  limit: number
): T[] {
  const seen = new Set<string>()
  const rows = [...homeRows, ...everywhere].filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)))
  return homeCityFirst(rows, homeCityId, limit)
}
