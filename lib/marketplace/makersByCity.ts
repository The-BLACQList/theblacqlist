// Track 3 (C base, founder pick "mix of b and c", 2026-12-15): Makers by City
// on Shop Home. Pure, so the grouping and the city filter are unit-tested.

export const MAKER_CITIES = 6
export const MAX_CITY_LENGTH = 60

export interface MakerCity {
  city: string
  makers: number
  /** Up to three maker names, most items first, for the card. */
  names: string[]
}

/**
 * Cities by how many different makers sell there, most first, then A to Z. A
 * maker is counted once per city however many items it has. Rows with no city
 * are left out.
 */
export function groupMakersByCity(
  rows: ReadonlyArray<{ maker: string; city: string | null }>,
  limit = MAKER_CITIES
): MakerCity[] {
  const byCity = new Map<string, Map<string, number>>()
  for (const r of rows) {
    const city = r.city?.trim()
    const maker = r.maker.trim()
    if (!city || !maker) continue
    const makers = byCity.get(city) ?? new Map<string, number>()
    makers.set(maker, (makers.get(maker) ?? 0) + 1)
    byCity.set(city, makers)
  }
  return [...byCity.entries()]
    .map(([city, makers]) => ({
      city,
      makers: makers.size,
      names: [...makers.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 3)
        .map(([name]) => name),
    }))
    .sort((a, b) => b.makers - a.makers || a.city.localeCompare(b.city))
    .slice(0, limit)
}

export function makersLabel(n: number): string {
  return n === 1 ? '1 Maker' : `${n} Makers`
}

/** The ?city= filter on All Products, trimmed and capped, or null. */
export function cleanCity(c: string | string[] | null | undefined): string | null {
  const one = Array.isArray(c) ? c[0] : c
  const t = one?.trim().slice(0, MAX_CITY_LENGTH) ?? ''
  return t ? t : null
}

export function cityProductsHref(city: string): string {
  return `/marketplace/products?city=${encodeURIComponent(city)}`
}

/** Items not already shown in an earlier row. */
export function withoutShown<T extends { id: string }>(items: readonly T[], shown: readonly { id: string }[], limit: number): T[] {
  const seen = new Set(shown.map((s) => s.id))
  return items.filter((i) => !seen.has(i.id)).slice(0, limit)
}
