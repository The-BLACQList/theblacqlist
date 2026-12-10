'use client'

import { useSyncExternalStore } from 'react'
import { CUE_PICKS_KEY, cuePicksValue } from '@/lib/listings/cuePicksParam'

/**
 * Cue's picks on its search page, for the List | Map switch (ticket 347).
 * CueSearchAnswer sets them when an answer lands and clears them when it goes,
 * and the switch and the phone pill add them to the map link as `cue=`, so
 * Map View shows the businesses Cue named. Like lib/assistant/mapBridge.ts,
 * it lives in memory only: never the words, never stored.
 */

let picks: readonly string[] | null = null
const listeners = new Set<() => void>()

export function setViewPicks(ids: readonly string[] | null): void {
  const next = ids && ids.length > 0 ? ids : null
  if ((next?.join('.') ?? '') === (picks?.join('.') ?? '')) return
  picks = next
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The picks Cue's answer on this page named, or null. */
export function useViewPicks(): readonly string[] | null {
  return useSyncExternalStore(
    subscribe,
    () => picks,
    () => null
  )
}

/** A link with Cue's picks added, unless it already names some. */
export function withCuePicks(href: string, ids: readonly string[] | null): string {
  const value = ids ? cuePicksValue(ids) : ''
  if (!value) return href
  const [path, query = ''] = href.split('?', 2)
  const params = new URLSearchParams(query)
  if (params.has(CUE_PICKS_KEY)) return href
  params.set(CUE_PICKS_KEY, value)
  return `${path}?${params.toString()}`
}
