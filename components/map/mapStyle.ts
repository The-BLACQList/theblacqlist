import { layers, namedFlavor } from '@protomaps/basemaps'
import type { LayerSpecification, StyleSpecification, SymbolLayerSpecification } from 'maplibre-gl'
import { MAP_FONT } from '@/lib/map/mapFonts'

/**
 * The basemap: a warm sand ground so the squares, groups and ink dots carry
 * all the contrast. No dark ground and no glow on the map itself. Protomaps
 * light flavor with the sand palette laid over it. Parks, water, campuses and
 * buildings each get their own step on that palette, and the labels have a
 * hierarchy (neighborhoods over major roads over minor roads), so people can
 * find their way by what they already know. Fully self-hosted tiles
 * (PMTiles in our own storage); fonts/sprites from the static basemaps-assets
 * bundle (TODO: copy into public/ for full self-hosting before scale).
 */
export const SAND = {
  ground: '#efe5d3',
  park: '#d3dbb4',
  minorRoad: '#f6efe2',
  majorRoad: '#fbf7ef',
  highway: '#e6cf9f',
  water: '#bcd3d6',
  buildings: '#e2d5bf',
  campus: '#eadcc2',
  hospital: '#ecdacf',
  industrial: '#e4dccb',
  pedestrian: '#f3ebdc',
  aerodrome: '#e6dccb',
  railway: '#b5a68e',
  label: '#a0927c',
  majorLabel: '#7d705c',
  placeLabel: '#6e6150',
  cityLabel: '#5a4e3f',
} as const

/**
 * Discover refresh (ticket 439): place and road names a step darker, over the
 * same ground. The palest, a small street's name, is 4.8:1 on sand.
 */
const CLEAR_LABELS = { label: '#6b5f4c', majorLabel: '#574c3c', placeLabel: '#3f362a', cityLabel: '#3f362a' } as const

/** The quiet road number sign, added to the map by addRoadShield (mapLayers.ts). */
export const ROAD_SHIELD = 'road-shield'

/** Map words are never under 12px (ticket 439). Zoom has to stay outermost, so each step is floored. */
function atLeast12(size: unknown): unknown {
  if (typeof size === 'number') return Math.max(12, size)
  if (!Array.isArray(size)) return size
  const first = size[0] === 'interpolate' ? 4 : size[0] === 'step' ? 2 : -1
  if (first < 0) return ['max', 12, size]
  return size.map((part, i) =>
    i < first || (i - first) % 2 === 1 ? part : typeof part === 'number' ? Math.max(12, part) : ['max', 12, part]
  )
}

/** Discover refresh (ticket 439): the brand font, readable sizes, and road numbers that don't look like a group. */
function clearLabels(layer: LayerSpecification): LayerSpecification {
  if (layer.type !== 'symbol' || !layer.layout?.['text-field']) return layer
  const font = JSON.parse(
    JSON.stringify(layer.layout['text-font'] ?? [MAP_FONT.regular])
      .replaceAll('Noto Sans Medium', MAP_FONT.medium)
      .replaceAll('Noto Sans Regular', MAP_FONT.regular)
  )
  const layout = { ...layer.layout, 'text-font': font, 'text-size': atLeast12(layer.layout['text-size'] ?? 16) }
  if (!layer.id.endsWith('roads_shields')) return { ...layer, layout } as LayerSpecification
  return {
    ...layer,
    layout: { ...layout, 'icon-image': ROAD_SHIELD, 'icon-text-fit': 'both', 'icon-text-fit-padding': [2, 5, 2, 5] },
    paint: { ...layer.paint, 'text-color': CLEAR_LABELS.label },
  } as LayerSpecification
}

/** Landmark label inks: one warm ink, with green space in a muted green. */
export const LANDMARK_INK = '#5a4e3f'
export const LANDMARK_GREEN = '#4d6a3c'

/**
 * The basemap points we keep: places people navigate by. Restaurants, shops,
 * schools, bus stops and the like are left out because our listings are the
 * businesses on this map, and those would compete with them.
 */
export const LANDMARK_KINDS = [
  'park',
  'garden',
  'zoo',
  'stadium',
  'university',
  'museum',
  'attraction',
  'theatre',
  'library',
  'townhall',
  'aerodrome',
  'station',
  'marina',
  'beach',
] as const

const GREEN_KINDS = ['park', 'garden', 'zoo', 'marina', 'beach']

/** The stock POI layer, narrowed to landmarks and sized for city zooms. */
function landmarkPois(layer: SymbolLayerSpecification): SymbolLayerSpecification {
  return {
    ...layer,
    filter: [
      'all',
      ['in', ['get', 'kind'], ['literal', [...LANDMARK_KINDS]]],
      ['>=', ['zoom'], ['get', 'min_zoom']],
    ],
    layout: {
      ...layer.layout,
      'text-size': ['interpolate', ['linear'], ['zoom'], 12, 11, 15, 13, 18, 15],
      'symbol-sort-key': ['get', 'min_zoom'],
    },
    paint: {
      ...layer.paint,
      'text-color': ['case', ['in', ['get', 'kind'], ['literal', GREEN_KINDS]], LANDMARK_GREEN, LANDMARK_INK],
      'text-halo-color': SAND.ground,
      'text-halo-width': 1.2,
      'icon-opacity': 0.85,
    },
  }
}

/**
 * Zoom where the detailed metro tiles take over from the country tiles. Below
 * it the map draws the low-zoom US archive (state lines, coasts and big city
 * names for the whole lower 48). From it up, the metro archive draws streets.
 */
export const DETAIL_ZOOM = 7

/** Country ground that stays under the metro tiles at every zoom. */
const US_GROUND_LAYERS = new Set(['earth', 'water'])

/**
 * The two stock layer sets, stacked. The country set sits underneath: its
 * earth and water fill the whole lower 48 at every zoom, so outside the metros
 * there is still a coastline, and the rest of it stops at DETAIL_ZOOM. The
 * metro set starts at DETAIL_ZOOM, so no label or line is drawn twice.
 */
function stackedLayers(flavor: Parameters<typeof layers>[1]): LayerSpecification[] {
  const country = layers('protomaps-us', flavor, { lang: 'en' }).flatMap((l): LayerSpecification[] => {
    if (l.id === 'background') return [l]
    if (US_GROUND_LAYERS.has(l.id)) return [{ ...l, id: `us-${l.id}` }]
    // Points of interest belong to city zooms only. Landcover (forest, farm,
    // grass) keeps the stock greens the sand palette has no step for, and at
    // country zoom it would paint most of the map; the plain sand ground reads
    // better under the city circles.
    if ((l.minzoom ?? 0) >= DETAIL_ZOOM || l.id === 'pois' || l.id === 'landcover') return []
    return [{ ...l, id: `us-${l.id}`, maxzoom: DETAIL_ZOOM }]
  })
  const metro = layers('protomaps', flavor, { lang: 'en' }).flatMap((l): LayerSpecification[] => {
    if (l.id === 'background') return []
    const minzoom = Math.max(l.minzoom ?? 0, DETAIL_ZOOM)
    if (l.id === 'pois' && l.type === 'symbol') return [landmarkPois({ ...l, minzoom })]
    return [{ ...l, minzoom } as LayerSpecification]
  })
  return [...country, ...metro]
}

/**
 * `metroTiles` and `usTiles` are z/x/y templates, from tileTemplate() in
 * lib/map/tileUrls.ts. `refresh` is the clearer labels of ticket 439; a map
 * that asks for it also needs mapGlyphUrl and addRoadShield.
 */
export function buildMapStyle(metroTiles: string, usTiles: string, refresh = false): StyleSpecification {
  const ink = refresh ? CLEAR_LABELS : SAND
  const base = namedFlavor('light')
  const flavor = {
    ...base,
    background: SAND.ground,
    earth: SAND.ground,
    park_a: SAND.park,
    park_b: SAND.park,
    wood_a: SAND.park,
    wood_b: SAND.park,
    scrub_a: SAND.park,
    scrub_b: SAND.park,
    zoo: SAND.park,
    water: SAND.water,
    buildings: SAND.buildings,
    school: SAND.campus,
    hospital: SAND.hospital,
    industrial: SAND.industrial,
    pedestrian: SAND.pedestrian,
    aerodrome: SAND.aerodrome,
    railway: SAND.railway,
    minor_service: SAND.minorRoad,
    minor_a: SAND.minorRoad,
    minor_b: SAND.minorRoad,
    link: SAND.minorRoad,
    major: SAND.majorRoad,
    highway: SAND.highway,
    roads_label_minor: ink.label,
    roads_label_major: ink.majorLabel,
    subplace_label: ink.placeLabel,
    city_label: ink.cityLabel,
    ocean_label: ink.label,
    country_label: ink.label,
    roads_label_minor_halo: SAND.ground,
    roads_label_major_halo: SAND.ground,
    subplace_label_halo: SAND.ground,
    city_label_halo: SAND.ground,
    // Founder: state lines must read clearly. Kept a step darker than the
    // place labels so they still read on sand.
    boundaries: '#8a8175',
    state_label: refresh ? ink.majorLabel : '#7d705c',
    state_label_halo: SAND.ground,
  }

  return {
    version: 8,
    glyphs: 'https://protomaps.github.io/basemaps-assets/fonts/{fontstack}/{range}.pbf',
    sprite: 'https://protomaps.github.io/basemaps-assets/sprites/v4/light',
    sources: {
      // The whole lower 48 at zooms 0 to 6 (blacqlist-us-lowzoom.pmtiles).
      'protomaps-us': {
        type: 'vector',
        tiles: [usTiles],
        minzoom: 0,
        maxzoom: 6,
        attribution:
          '<a href="https://protomaps.com">Protomaps</a> © <a href="https://openstreetmap.org">OpenStreetMap</a>',
      },
      protomaps: {
        type: 'vector',
        tiles: [metroTiles],
        // Its layers start at DETAIL_ZOOM, so no tile below it is ever asked for.
        minzoom: DETAIL_ZOOM,
        maxzoom: 14,
        attribution:
          '<a href="https://protomaps.com">Protomaps</a> © <a href="https://openstreetmap.org">OpenStreetMap</a>',
      },
    },
    // Landmarks only. Our own landmark list and the listings are added on top
    // at runtime, so they win any label collision with these.
    layers: refresh ? stackedLayers(flavor).map(clearLabels) : stackedLayers(flavor),
  }
}

/**
 * City fly-to targets (matches cities.latitude/longitude seeds).
 *
 * Centers are copied verbatim from `supabase/seed.sql` so the map lands where
 * the database says the city is. Zooms are set against the *measured* bounding
 * box of each city's seeded listings — see the geocode dry-run report in
 * `docs/blacqlist/data/` — rather than guessed from the city's nominal size, so
 * a tight corpus isn't framed as if it filled the metro.
 *
 * Los Angeles is the case where those two disagree: its seeded center is
 * downtown, but the listings cluster southwest (Leimert Park, Crenshaw, Baldwin
 * Hills). 10.2 covers the whole 0.143° × 0.159° span from that offset center.
 *
 * The seven cities from national seeding batch 1 (2026-10-15) break the
 * verbatim-center rule on purpose: each is centered on the bounding box of its
 * own published, pinned listings, so the opening frame shows the corpus rather
 * than a downtown point it may sit beside. They have no landmark list yet.
 */
export const CITY_VIEWS: Record<string, { center: [number, number]; zoom: number; label: string }> =
  {
    'atlanta-ga': { center: [-84.388, 33.749], zoom: 11, label: 'Atlanta' },
    'houston-tx': { center: [-95.3698, 29.7604], zoom: 10.6, label: 'Houston' },
    'chicago-il': { center: [-87.6298, 41.8781], zoom: 10.8, label: 'Chicago' },
    'los-angeles-ca': { center: [-118.243683, 34.052235], zoom: 10.2, label: 'Los Angeles' },
    'washington-dc': { center: [-77.036873, 38.907192], zoom: 11.2, label: 'Washington DC' },
    'new-orleans-la': { center: [-90.071533, 29.951065], zoom: 10.9, label: 'New Orleans' },
    'new-york-ny': { center: [-73.956, 40.7425], zoom: 10.9, label: 'New York' },
    'philadelphia-pa': { center: [-75.183, 39.9825], zoom: 11.4, label: 'Philadelphia' },
    'dallas-tx': { center: [-96.8425, 32.7625], zoom: 10.6, label: 'Dallas' },
    'detroit-mi': { center: [-83.092, 42.3865], zoom: 10.9, label: 'Detroit' },
    'baltimore-md': { center: [-76.6215, 39.2945], zoom: 11.5, label: 'Baltimore' },
    'memphis-tn': { center: [-90.0005, 35.111], zoom: 11.1, label: 'Memphis' },
    'charlotte-nc': { center: [-80.827, 35.262], zoom: 11.3, label: 'Charlotte' },
  }

/** The map's opening view: every city at once, framed on the lower 48. */
export const ALL_CITIES = 'all'

/** South-west and north-east corners of the lower 48, for fitBounds. */
export const US_BOUNDS: [[number, number], [number, number]] = [
  [-124.8, 24.5],
  [-66.9, 49.4],
]

/** The city choices in display order, with All cities first. */
export const CITY_CHOICES: Array<{ slug: string; label: string }> = [
  { slug: ALL_CITIES, label: 'All Cities' },
  ...Object.entries(CITY_VIEWS).map(([slug, view]) => ({ slug, label: view.label })),
]

/** A `?city=` value the map can open on, else All cities. */
export function initialCity(param: string | null | undefined): string {
  return param && Object.hasOwn(CITY_VIEWS, param) ? param : ALL_CITIES
}
