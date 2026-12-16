// Track 3: the words a Shop search matches on. Pure, so tests pin it and the
// client search box can share it.

/** At most this many words count; the rest are dropped. */
export const MAX_SEARCH_WORDS = 5

/** A search query at most this long; longer is cut. */
export const MAX_SEARCH_LENGTH = 80

/** Letters and numbers, with inner apostrophes or hyphens: "kid's", "t-shirt". */
const WORD = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu

/** The distinct words of a query, lower case, in order. Empty for a blank query. */
export function searchWords(q: string | null | undefined): string[] {
  if (!q) return []
  const found = q.slice(0, MAX_SEARCH_LENGTH).normalize('NFKC').toLowerCase().match(WORD) ?? []
  return [...new Set(found)].slice(0, MAX_SEARCH_WORDS)
}

/** The query as the page shows it back: trimmed and cut, or null when blank. */
export function cleanQuery(q: string | string[] | null | undefined): string | null {
  const one = Array.isArray(q) ? q[0] : q
  const t = one?.trim().slice(0, MAX_SEARCH_LENGTH) ?? ''
  return t ? t : null
}

/** Where the Shop search goes. */
export function shopSearchHref(q: string): string {
  return `/marketplace/products?q=${encodeURIComponent(q)}`
}
