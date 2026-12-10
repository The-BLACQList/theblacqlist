/**
 * Cue's picks in the address (ticket 347, founder 2026-12-10: "make sure Cue
 * is included"). `cue=<id>.<id>…` holds the businesses Cue named, in Cue's
 * order, so they carry between the list and the map like the rest of the
 * search, and Back or Show All returns to the search.
 *
 * Pure and client-safe. Only listing ids travel: never the words of the
 * conversation.
 */

/** The address key. */
export const CUE_PICKS_KEY = 'cue'

/** The most picks kept: Cue shows six cards at most. */
export const CUE_PICKS_MAX = 6

const LISTING_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** The picks an address names, or null when it names none (or only bad ones). */
export function parseCuePicks(value: string | null | undefined): string[] | null {
  if (!value) return null
  const ids: string[] = []
  for (const part of value.split('.')) {
    const id = part.trim().toLowerCase()
    if (LISTING_ID.test(id) && !ids.includes(id)) ids.push(id)
    if (ids.length === CUE_PICKS_MAX) break
  }
  return ids.length > 0 ? ids : null
}

/** The address value for some picks; empty (clears the key) when none are valid. */
export function cuePicksValue(ids: readonly string[]): string {
  return parseCuePicks(ids.join('.'))?.join('.') ?? ''
}

/**
 * A list page's address without Cue's picks or the page number: its Show All.
 * `params` is the page's own query, as firstSearchValues gives it.
 */
export function withoutCuePicks(
  path: string,
  params: Readonly<Record<string, string | undefined>>
): string {
  const out = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value && key !== CUE_PICKS_KEY && key !== 'page') out.append(key, value)
  }
  const qs = out.toString()
  return qs ? `${path}?${qs}` : path
}
