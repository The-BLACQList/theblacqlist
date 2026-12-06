import { createClient } from '@/lib/supabase/server'
import { hasUnresolved, resolveFacetParams, searchFacetedIds } from '@/lib/listings/facets'
import type { ListingsClient, ListingsParams } from '@/lib/listings/query'
import { stripFillerPhrases, withTechIt } from '@/lib/search/understand'

/**
 * How many Creators match the search the visitor ran on Businesses (ticket
 * 326). Photographers, designers, artists, musicians and dancers live on the
 * Creators tab only, so a Businesses search for "photographer" points there.
 *
 * [Decision — founder, 2026-12-06] "Creators only + a pointer".
 *
 * Counts what the link opens: the Creators tab keeps the search words, the
 * city and Near Me (lib/listings/tabHref.ts), so the count uses the same
 * keys and nothing else. One row is asked for; only the total is read.
 * Never throws: a failed count is 0, and 0 shows no line.
 */
export async function countCreatorMatches(
  params: Pick<ListingsParams, 'q' | 'city' | 'lat' | 'lng' | 'radius'>,
  client?: ListingsClient
): Promise<number> {
  const q = params.q ? stripFillerPhrases(withTechIt(params.q)).trim() : ''
  if (!q) return 0
  try {
    const supabase = client ?? (await createClient())
    const { params: resolved, unresolved } = await resolveFacetParams(supabase, {
      q,
      type: 'creator',
      city: params.city,
      lat: params.lat,
      lng: params.lng,
      radius: params.radius,
    })
    if (hasUnresolved(unresolved)) return 0
    const { total, error } = await searchFacetedIds(supabase, resolved, 'relevance', 1, 0)
    return error ? 0 : total
  } catch {
    return 0
  }
}

/** "1 Match in Creators" / "9 Matches in Creators" (Title Case, ticket 205). */
export function creatorsPointerLabel(count: number): string {
  return `${count} ${count === 1 ? 'Match' : 'Matches'} in Creators`
}
