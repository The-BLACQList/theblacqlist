'use client'

import { useEffect, useState } from 'react'

/** What GET /api/map/search answers (ticket 345). The facet data is for the Quick Bar. */
export interface MapSearchAnswer {
  ids: string[]
  total: number
  [key: string]: unknown
}

export interface MapSearchState {
  /**
   * The ids Discover would show. While a new search is out, the last answer
   * stays, so the pins don't blink. Null with no search, before the first
   * answer, or when the search failed.
   */
  ids: ReadonlySet<string> | null
  answer: MapSearchAnswer | null
  /** A search is out and its answer has not come back. */
  pending: boolean
  /** The current search did not answer; the map filters on its own. */
  failed: boolean
}

interface Held {
  query: string | null
  ids: ReadonlySet<string> | null
  answer: MapSearchAnswer | null
  failed: boolean
}

/**
 * Asks the server which listings match the address (ticket 347). Null asks
 * nothing. A newer search cancels the one still out, so an old answer never
 * lands over a new one.
 */
export function useMapSearch(query: string | null): MapSearchState {
  const [held, setHeld] = useState<Held>({ query: null, ids: null, answer: null, failed: false })

  useEffect(() => {
    if (query === null) return
    const abort = new AbortController()
    fetch(`/api/map/search?${query}`, { signal: abort.signal })
      .then((res) =>
        res.ok
          ? (res.json() as Promise<MapSearchAnswer>)
          : Promise.reject(new Error(`${res.status}`))
      )
      .then((answer) => {
        if (!Array.isArray(answer.ids)) throw new Error('no ids')
        setHeld({ query, ids: new Set(answer.ids), answer, failed: false })
      })
      .catch(() => {
        if (abort.signal.aborted) return
        setHeld((prev) => ({ ...prev, query, failed: true }))
      })
    return () => abort.abort()
  }, [query])

  if (query === null) return { ids: null, answer: null, pending: false, failed: false }
  if (held.query !== query)
    return { ids: held.failed ? null : held.ids, answer: held.answer, pending: true, failed: false }
  if (held.failed) return { ids: null, answer: null, pending: false, failed: true }
  return { ids: held.ids, answer: held.answer, pending: false, failed: false }
}
