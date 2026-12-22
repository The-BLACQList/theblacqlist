import type { Map as MlMap } from 'maplibre-gl'

/** One group circle in view, in pixels from the map's top left. */
export interface MapGroup {
  id: number
  count: number
  lng: number
  lat: number
  x: number
  y: number
  size: number
}

/** The circle's width: its radius steps in addListingLayers, plus the 2px ring. */
export function groupSize(count: number): number {
  return 2 * ((count >= 30 ? 25 : count >= 10 ? 19 : 15) + 2)
}

/** Reading order: rows from the top, then left to right. Marks within a row's height count as one row. */
export function inReadingOrder<T extends { x: number; y: number }>(marks: readonly T[], row = 44): T[] {
  const sorted = [...marks].sort((a, b) => a.y - b.y)
  const rows: T[][] = []
  for (const mark of sorted) {
    const last = rows.at(-1)
    if (last && mark.y - last[0]!.y < row) last.push(mark)
    else rows.push([mark])
  }
  return rows.flatMap((r) => r.sort((a, b) => a.x - b.x))
}

interface Edges {
  left: number
  top: number
  right: number
  bottom: number
}

/** How far to pan so a mark and its focus ring show whole; null when they do already. */
export function panIntoView(mark: Edges, clear: Edges, gap = 10): [number, number] | null {
  const along = (from: number, to: number, start: number, end: number) =>
    from < start + gap ? from - start - gap : to > end - gap ? to - end + gap : 0
  const x = along(mark.left, mark.right, clear.left, clear.right)
  const y = along(mark.top, mark.bottom, clear.top, clear.bottom)
  return x || y ? [Math.round(x), Math.round(y)] : null
}

export function sameGroups(a: readonly MapGroup[], b: readonly MapGroup[]): boolean {
  return (
    a.length === b.length &&
    a.every((g, i) => g.id === b[i]!.id && g.count === b[i]!.count && Math.abs(g.x - b[i]!.x) < 1 && Math.abs(g.y - b[i]!.y) < 1)
  )
}

/** The groups the map is drawing, each once, leaving out any under the phone's sheet. */
export function readGroups(map: MlMap, box: HTMLElement | null): MapGroup[] {
  if (!map.getLayer('clusters')) return []
  const { clientWidth: width, clientHeight: height } = map.getContainer()
  const rect = box?.getBoundingClientRect()
  const sheet = box?.querySelector('[data-map-sheet]')?.getBoundingClientRect()
  const floor = rect && sheet ? sheet.top - rect.top : height
  const found = new Map<number, MapGroup>()
  // A group on a tile edge comes back once per tile.
  for (const f of map.queryRenderedFeatures({ layers: ['clusters'] })) {
    const id = f.properties?.cluster_id as number | undefined
    if (id === undefined || found.has(id) || f.geometry.type !== 'Point') continue
    const [lng, lat] = f.geometry.coordinates as [number, number]
    const { x, y } = map.project([lng, lat])
    if (x < 0 || x > width || y < 0 || y > floor) continue
    const count = Number(f.properties.point_count)
    found.set(id, { id, count, lng, lat, x, y, size: groupSize(count) })
  }
  return inReadingOrder([...found.values()])
}
