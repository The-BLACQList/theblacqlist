/**
 * The link to a Discover tab (ticket 322).
 *
 * Keeps what means the same thing on every tab: the search words, the city
 * and Near Me. Drops the rest, since a category, a collection chip or How You
 * Get It on Businesses has no meaning on Creators or Events, and a filter
 * carried across would quietly empty the next tab.
 *
 * Pure and client-safe.
 */

import type { DiscoverTab } from '@/lib/listings/kind'

const KEPT_KEYS = ['q', 'city', 'lat', 'lng', 'radius'] as const

export function tabHref(
  basePath: string,
  tab: DiscoverTab,
  params: Readonly<Record<string, string | string[] | undefined>>
): string {
  const out = new URLSearchParams()
  if (tab !== 'businesses') out.set('tab', tab)
  for (const key of KEPT_KEYS) {
    const raw = params[key]
    const value = Array.isArray(raw) ? raw[0] : raw
    if (value) out.set(key, value)
  }
  const qs = out.toString()
  return qs ? `${basePath}?${qs}` : basePath
}
