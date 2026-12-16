import 'server-only'

import { queryListings } from '@/lib/listings/query'
import type { DiscoveryEntity } from '@/types'

import { FRESH_PLACE_KINDS, FRESH_PLACES_PER_ROW, type FreshPlaceKind } from './freshPlaceKinds'

// Track 3 (founder, 2026-12-16): "We can't sell it fresh in the shop, but we
// can direct people on where to purchase Black-owned nearby, including the
// farms and grocery stores." The Fresh Near You page lists businesses from
// the directory in these categories. A row whose read fails is left out, so
// the rest of the page still shows.

export interface FreshPlaceRow extends FreshPlaceKind {
  entities: DiscoveryEntity[]
  total: number
}

export async function loadFreshPlaces(): Promise<FreshPlaceRow[]> {
  const rows = await Promise.all(
    FRESH_PLACE_KINDS.map(async (kind) => {
      try {
        const r = await queryListings({ category: kind.category, businessesOnly: true, noSponsored: true })
        return { ...kind, entities: r.entities.slice(0, FRESH_PLACES_PER_ROW), total: r.total }
      } catch (err) {
        console.error('[freshPlaces] read failed', kind.category, err instanceof Error ? err.message : err)
        return { ...kind, entities: [], total: 0 }
      }
    })
  )
  return rows.filter((r) => r.entities.length > 0)
}
