// =============================================================================
// Map label fonts (ticket 439)
// =============================================================================
// The basemap host has no Inter or Jost, so the site serves its own glyphs from
// public/map-fonts (built by scripts/build-map-glyphs.mjs). Only the ranges
// English place names use are built; any other letter comes from the host, in
// the closest stock face.
// =============================================================================

export const MAP_FONT = { regular: 'Inter Regular', medium: 'Inter Medium', count: 'Jost Medium' } as const

const BUILT_RANGES = new Set(['0-255', '8192-8447'])
const FACES: Record<string, { folder: string; stand: string }> = {
  [MAP_FONT.regular]: { folder: 'inter-regular', stand: 'Noto Sans Regular' },
  [MAP_FONT.medium]: { folder: 'inter-medium', stand: 'Noto Sans Medium' },
  [MAP_FONT.count]: { folder: 'jost-medium', stand: 'Noto Sans Medium' },
}

/** Where a glyph file really is: ours for our fonts, else the host's own address. */
export function mapGlyphUrl(url: string, origin: string): string {
  const asked = /\/([^/]+)\/(\d+-\d+)\.pbf$/.exec(url)
  const name = asked ? decodeURIComponent(asked[1]!) : ''
  const face = Object.hasOwn(FACES, name) ? FACES[name]! : null
  if (!asked || !face) return url
  const range = asked[2]!
  if (BUILT_RANGES.has(range)) return `${origin}/map-fonts/${face.folder}/${range}.pbf`
  return url.replace(`/${asked[1]}/`, `/${encodeURIComponent(face.stand)}/`)
}
