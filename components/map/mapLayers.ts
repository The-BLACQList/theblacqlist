import type { ExpressionSpecification, Map as MlMap, MapGeoJSONFeature, Point } from 'maplibre-gl'
import { ROAD_SHIELD, SAND } from '@/components/map/mapStyle'
import type { LandmarkCollection, LandmarkId } from '@/lib/map/landmarks'
import { MAP_FONT } from '@/lib/map/mapFonts'

export const INK = '#1d1c1d'
const GOLD = '#c4a065'
export const DOT_LAYERS = ['dots', 'clusters'] as const
/** Our own landmarks, diamond and name together. */
export const LANDMARK_LAYER = 'landmarks'

/** The thin dark line outside a dot's white ring (ticket 439). */
const DOT_EDGES = 'dot-edges'
const DOT = {
  ink: { rest: 4, hover: 5, selected: 9 },
  white: { rest: 2.5, hover: 3, selected: 4 },
  edge: { rest: 0.75, hover: 1.5, selected: 1.5 },
}

const IS_POINT: ExpressionSpecification = ['!', ['has', 'point_count']]

/**
 * The GL layers (ticket 244, Calm Map): groups as white circles with an ink
 * ring and their count, the only number on the map, and every business not
 * drawn as a square as a small ink dot. Squares are HTML markers;
 * `setSquareIds` hides their dots so a business is never drawn twice. Every
 * listing stays in the source, so a group counts everyone in it. `refresh`
 * (ticket 439) draws the dots solid with a white edge.
 */
export function addListingLayers(map: MlMap, refresh = false): void {
  map.addSource('listings', {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] },
    cluster: true,
    clusterRadius: 46,
    clusterMaxZoom: 12,
    promoteId: 'id',
  })
  map.addLayer({
    id: 'clusters',
    type: 'circle',
    source: 'listings',
    filter: ['has', 'point_count'],
    paint: {
      'circle-color': '#ffffff',
      'circle-stroke-color': INK,
      'circle-stroke-width': refresh ? 2 : 1.5,
      'circle-radius': ['step', ['get', 'point_count'], 15, 10, 19, 30, 25],
    },
  })
  map.addLayer({
    id: 'cluster-count',
    type: 'symbol',
    source: 'listings',
    filter: ['has', 'point_count'],
    layout: {
      'text-field': ['get', 'point_count_abbreviated'],
      // Jost has no glyph set on the basemap host, so the closest stock face.
      'text-font': [refresh ? MAP_FONT.count : 'Noto Sans Medium'],
      'text-size': refresh ? 14 : 13,
    },
    paint: { 'text-color': INK },
  })
  const selected: ExpressionSpecification = ['boolean', ['feature-state', 'selected'], false]
  const hover: ExpressionSpecification = ['boolean', ['feature-state', 'hover'], false]
  if (refresh) {
    // Ink, a white ring, and a hairline of ink outside it, so a dot stands out
    // on any ground. Selected: the same mark, twice the size.
    const { ink, white, edge } = DOT
    const by = (part: Record<'rest' | 'hover' | 'selected', number>): ExpressionSpecification =>
      ['case', selected, part.selected, hover, part.hover, part.rest]
    map.addLayer({
      id: DOT_EDGES,
      type: 'circle',
      source: 'listings',
      filter: IS_POINT,
      paint: {
        'circle-radius': by({
          rest: ink.rest + white.rest + edge.rest,
          hover: ink.hover + white.hover + edge.hover,
          selected: ink.selected + white.selected + edge.selected,
        }),
        'circle-color': INK,
      },
    })
    map.addLayer({
      id: 'dots',
      type: 'circle',
      source: 'listings',
      filter: IS_POINT,
      paint: {
        'circle-radius': by(ink),
        'circle-color': INK,
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': by(white),
      },
    })
    return
  }
  map.addLayer({
    id: 'dots',
    type: 'circle',
    source: 'listings',
    filter: IS_POINT,
    paint: {
      // Selected: bigger, solid, gold ring. Hover from its card: solid ink.
      'circle-radius': ['case', selected, 7, hover, 5.5, 4],
      'circle-color': INK,
      'circle-opacity': ['case', ['any', selected, hover], 1, 0.55],
      'circle-stroke-color': ['case', selected, GOLD, '#ffffff'],
      'circle-stroke-width': ['case', selected, 2.5, 1.5],
    },
  })
}

/**
 * The dot or group nearest a finger, within a 44px square (ticket 439): a dot
 * is 13px across, far smaller than a fingertip.
 */
export function nearestMark(map: MlMap, at: Point): MapGeoJSONFeature | null {
  return nearest(map, at, DOT_LAYERS)
}

/** How far a point feature's own spot is from a tap, in pixels. */
function gapTo(map: MlMap, at: Point, feature: MapGeoJSONFeature): number {
  if (feature.geometry.type !== 'Point') return Infinity
  return map.project(feature.geometry.coordinates as [number, number]).dist(at)
}

/** The feature closest to a tap, inside a 44px box around it. */
function nearest(map: MlMap, at: Point, layers: readonly string[]): MapGeoJSONFeature | null {
  const reach = 22
  const found = map.queryRenderedFeatures(
    [
      [at.x - reach, at.y - reach],
      [at.x + reach, at.y + reach],
    ],
    { layers: [...layers] }
  )
  let best: MapGeoJSONFeature | null = null
  let gap = Infinity
  for (const feature of found) {
    const away = gapTo(map, at, feature)
    if (away < gap) [best, gap] = [feature, away]
  }
  return best
}

/** Right on a landmark's name, only a business this close to the finger still wins. */
const ON_NAME = 12

/** The landmark under a click, by its diamond or its name, and how close it counts as. */
function landmarkAt(map: MlMap, at: Point, coarse: boolean): { id: LandmarkId; gap: number } | null {
  if (!map.getLayer(LANDMARK_LAYER)) return null
  const exact = map.queryRenderedFeatures(at, { layers: [LANDMARK_LAYER] })[0]
  // A finger gets a 44px target around the diamond.
  const found = exact ?? (coarse ? nearest(map, at, [LANDMARK_LAYER]) : null)
  if (!found?.properties.id) return null
  const gap = gapTo(map, at, found)
  return { id: found.properties.id as LandmarkId, gap: exact ? Math.min(gap, ON_NAME) : gap }
}

export type MapPick =
  | { on: 'group'; feature: MapGeoJSONFeature }
  | { on: 'listing'; id: string }
  | { on: 'landmark'; id: LandmarkId }

/**
 * What a click on the canvas opens, when it is not right on a dot or a group:
 * those have their own click handlers, so a business wins wherever the two
 * overlap (ticket 461). For a finger that lands beside a business, the closer of
 * the two wins, and the business on a tie. Null is bare map.
 */
export function pickAt(map: MlMap, at: Point, { coarse, refresh }: { coarse: boolean; refresh: boolean }): MapPick | null {
  const landmark = landmarkAt(map, at, coarse)
  // The old design has no wider reach for dots, so it only matters over a landmark.
  const mark = coarse && (refresh || landmark) ? nearestMark(map, at) : null
  if (landmark && !(mark && gapTo(map, at, mark) <= landmark.gap)) return { on: 'landmark', id: landmark.id }
  if (mark?.properties.point_count) return { on: 'group', feature: mark }
  if (mark?.properties.id) return { on: 'listing', id: mark.properties.id as string }
  return null
}

/** Hide the dots of the businesses drawn as squares. */
export function setSquareIds(map: MlMap, ids: readonly string[]): void {
  for (const layer of ['dots', DOT_EDGES]) {
    if (!map.getLayer(layer)) continue
    map.setFilter(
      layer,
      ids.length ? ['all', IS_POINT, ['!', ['in', ['get', 'id'], ['literal', [...ids]]]]] : IS_POINT
    )
  }
}

/**
 * What the map is drawing right now: the ids of businesses standing on their
 * own (not folded into a group) and whether any group shows. Read after the
 * map goes idle, when the source has settled for this zoom.
 */
export function readLooseIds(map: MlMap): { loose: Set<string>; groups: boolean } {
  const loose = new Set<string>()
  if (!map.getLayer('clusters')) return { loose, groups: false }
  // The source, not the rendered dots: a square's dot is filtered out, but the
  // business still stands on its own. Ids outside the view are harmless, the
  // squares are picked from the listings in view.
  for (const f of map.querySourceFeatures('listings')) {
    if (!f.properties?.point_count && typeof f.properties?.id === 'string') loose.add(f.properties.id)
  }
  const groups = map.queryRenderedFeatures({ layers: ['clusters'] }).length > 0
  return { loose, groups }
}

const LANDMARK_ICON = 'landmark-diamond'
const LANDMARK_GOLD = [196, 160, 101] as const // #C4A065
/** Ticket 439: white with a grey edge, so gold only ever means a claimed page with a logo. */
const LANDMARK_WHITE = { fill: [255, 255, 255], edge: [89, 87, 88] } as const // edge: charcoal
const LANDMARK_HALO = '#efe5d3' // SAND.ground

/** A small rounded sign for road numbers, the ground's own colour with a sand edge (ticket 439). */
export function addRoadShield(map: MlMap): void {
  if (map.hasImage(ROAD_SHIELD)) return
  const hex = (color: string) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16))
  const [fill, edge] = [hex(SAND.ground), hex('#c9b998')]
  const size = 24
  const corner = 8
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // How far this pixel is inside the rounded square.
      const dx = Math.max(corner - x - 0.5, x + 0.5 - (size - corner), 0)
      const dy = Math.max(corner - y - 0.5, y + 0.5 - (size - corner), 0)
      const inside = Math.min(x + 0.5, y + 0.5, size - x - 0.5, size - y - 0.5, corner - Math.hypot(dx, dy))
      const [r, g, b] = inside < 2 ? edge : fill
      data.set([r!, g!, b!, Math.round(Math.min(1, Math.max(0, inside + 0.5)) * 255)], (y * size + x) * 4)
    }
  }
  map.addImage(
    ROAD_SHIELD,
    { width: size, height: size, data },
    { pixelRatio: 2, stretchX: [[9, 15]], stretchY: [[9, 15]], content: [4, 4, 20, 20] }
  )
}

/**
 * A small gold diamond with an ink edge, drawn into pixels here so the map needs
 * no extra asset or canvas. 2x density, so it is 12 CSS px wide; the white one
 * of the refresh (ticket 439) is 18, the size the picked board draws it.
 */
function landmarkDiamond(refresh: boolean): { width: number; height: number; data: Uint8Array } {
  const size = refresh ? 36 : 24
  const fill = refresh ? LANDMARK_WHITE.fill : LANDMARK_GOLD
  const rim = refresh ? LANDMARK_WHITE.edge : [29, 28, 29]
  const c = (size - 1) / 2
  const r = size / 2 - 1
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.abs(x - c) + Math.abs(y - c)
      const alpha = Math.min(1, Math.max(0, r - d + 0.5))
      if (alpha === 0) continue
      const edge = d > r - (refresh ? 5.5 : 2.5)
      const i = (y * size + x) * 4
      data[i] = edge ? rim[0]! : fill[0]!
      data[i + 1] = edge ? rim[1]! : fill[1]!
      data[i + 2] = edge ? rim[2]! : fill[2]!
      data[i + 3] = Math.round(alpha * 255)
    }
  }
  return { width: size, height: size, data }
}

/**
 * Our own landmarks: HBCUs and Black history and culture districts, from
 * lib/map/landmarks.ts. Added before the listing layers so listings draw on top,
 * and after the basemap so these win label collisions with its landmarks. The
 * diamond and the name both open the landmark's story (ticket 461, pickAt), and
 * a business always wins where they overlap. A canvas can't take focus, so
 * MapLandmarks lays buttons over them for the keyboard.
 */
export function addLandmarkLayers(map: MlMap, data: LandmarkCollection, refresh = false): void {
  if (!map.hasImage(LANDMARK_ICON)) map.addImage(LANDMARK_ICON, landmarkDiamond(refresh), { pixelRatio: 2 })
  map.addSource('landmarks', { type: 'geojson', data })
  map.addLayer({
    id: LANDMARK_LAYER,
    type: 'symbol',
    source: 'landmarks',
    minzoom: 10,
    layout: {
      'icon-image': LANDMARK_ICON,
      'text-optional': true,
      'text-field': ['step', ['zoom'], '', 11, ['get', 'name']],
      'text-font': [refresh ? MAP_FONT.medium : 'Noto Sans Medium'],
      'text-size': ['interpolate', ['linear'], ['zoom'], 11, refresh ? 12 : 11.5, 15, 14],
      'text-variable-anchor': ['left', 'right', 'top', 'bottom'],
      'text-radial-offset': refresh ? 1 : 0.9,
      'text-justify': 'auto',
      'text-max-width': 9,
    },
    paint: {
      'text-color': INK,
      'text-halo-color': LANDMARK_HALO,
      'text-halo-width': 1.5,
    },
  })
}
