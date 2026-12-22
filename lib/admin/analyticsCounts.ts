import 'server-only'

import { createServiceClient } from '@/lib/supabase/server'

/** Supabase answers with at most 1,000 rows, so a full count reads page by page. */
export const PAGE_ROWS = 1000

export async function readAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
  max = 50
): Promise<T[]> {
  const all: T[] = []
  for (let i = 0; i < max; i++) {
    const { data, error } = await page(i * PAGE_ROWS, (i + 1) * PAGE_ROWS - 1)
    if (error || !data) break
    all.push(...data)
    if (data.length < PAGE_ROWS) break
  }
  return all
}

export interface CityCount {
  name: string
  slug: string
  count: number
}

type CityRow = { id: string; cities: { name: string; slug: string } | null }

/** Published, not-deleted listings by city, biggest first. */
export function countByCity(rows: CityRow[]): CityCount[] {
  const by = new Map<string, CityCount>()
  for (const { cities: c } of rows) {
    if (!c) continue
    const seen = by.get(c.slug)
    if (seen) seen.count++
    else by.set(c.slug, { name: c.name, slug: c.slug, count: 1 })
  }
  return [...by.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
}

/** Every published listing's city, not just the first 1,000 rows. */
export function readCityRows(db = createServiceClient()): Promise<CityRow[]> {
  return readAll<CityRow>((from, to) =>
    db
      .from('listings')
      .select('cities(name, slug), id')
      .eq('status', 'published')
      .is('deleted_at', null)
      .order('id')
      .range(from, to)
  )
}

/** The searches that matched nothing, most asked first. Case is ignored. */
export function topQueries(rows: { query: string }[], limit: number) {
  const by = new Map<string, { query: string; count: number }>()
  for (const { query } of rows) {
    const key = query.toLowerCase()
    const seen = by.get(key)
    if (seen) seen.count++
    else by.set(key, { query, count: 1 })
  }
  return [...by.values()]
    .sort((a, b) => b.count - a.count || a.query.localeCompare(b.query))
    .slice(0, limit)
}

export async function getEmptySearches(sinceIso: string, limit = 5) {
  const db = createServiceClient()
  const rows = await readAll<{ query: string }>((from, to) =>
    db
      .from('search_events')
      .select('query, id')
      .eq('result_count', 0)
      .gte('created_at', sinceIso)
      .order('id')
      .range(from, to)
  )
  return topQueries(rows, limit)
}

/** Searches in the period that matched nothing as typed. */
export async function countEmptySearches(sinceIso: string): Promise<number> {
  const { count } = await createServiceClient()
    .from('search_events')
    .select('id', { count: 'exact', head: true })
    .eq('result_count', 0)
    .gte('created_at', sinceIso)
  return count ?? 0
}

export async function countPlacesListed(): Promise<number> {
  const { count } = await createServiceClient()
    .from('listings')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'published')
    .is('deleted_at', null)
  return count ?? 0
}
