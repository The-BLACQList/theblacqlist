/**
 * Shop My List (ticket 218): matching a shopper's list to Shop items.
 *
 * Pure and client-safe: no server imports, no React. The server builds the
 * catalog (lib/ai/cue/shopData.ts) and runs `matchLine` for each line; the
 * page (/marketplace/list) groups the rows with `groupRows`. The tests run
 * every rule here without a database.
 *
 * ── How a line is matched ────────────────────────────────────────────────────
 * Cue reads the list once and hands each line back as a few search phrases
 * ("bbq sauce", "barbecue sauce"), flagging a line too vague to pick for the
 * shopper ("bread"). Each phrase is scored against an item's name and brand
 * (full weight) and its product type and department (part weight). An item
 * matches when half the phrase's words are found and one of them is in the
 * name or type. With no model (mock, or the model failed) the line itself is
 * the phrase.
 *
 * ── Where you get it ─────────────────────────────────────────────────────────
 * Each match is tagged for this shopper, best first:
 *   in_your_stores  an approved stockist at a store the shopper picked
 *   ships           a seller item sold through the cart (shipping or download)
 *   near_you        a seller item with pickup, its shop within NEAR_MILES
 * An item with no tag is out of reach for this shopper. If that's all a line
 * found, the row says so ("not_here") rather than "we don't have this".
 *
 * Seller items come from the purchasable view only, and their variants carry
 * stock after open holds (221, amended 2026-11-13). Nothing here stores a line.
 */

import { distanceMiles, type LatLng } from '@/lib/map/distance'
import { NEAR_MILES } from '@/lib/marketplace/myStores/shared'
import { normalizeQuery, stem } from '@/lib/search/assist'
import type { WeeklyHours } from '@/types'

// ─── Shapes ──────────────────────────────────────────────────────────────────

/** How a seller item reaches the shopper, or 'stores' for a directory item. */
export type ProductHow = 'ships' | 'download' | 'pickup' | 'stores'

export interface ListVariant {
  id: string
  /** "Size: 8 oz", or null for an item with one variant. */
  label: string | null
  priceCents: number
  /** Left after open holds, or null when stock is unlimited. */
  available: number | null
}

/** The seller's shop, for Near You and the Ships to You count. */
export interface ListShop {
  id: string
  name: string
  href: string
  hours: WeeklyHours | null
}

export type ListTag =
  | {
      kind: 'in_your_stores'
      storeId: string
      brandUpdatedAt: string | null
      /** The stockist row, for Tell Us It's Not There (407). */
      stockistId?: string
      reportedAt?: string | null
    }
  | { kind: 'ships' }
  | {
      kind: 'near_you'
      miles: number
      /** The shop's point, for its pin on the map (407). */
      point?: LatLng
    }

/** A product as the list page and Cue see it. Public fields only. */
export interface ListProduct {
  kind: 'seller' | 'directory'
  id: string
  slug: string
  name: string
  brand: string
  department: string | null
  imageUrl: string | null
  how: ProductHow
  /** Seller items: the lowest in-stock price. */
  priceCents: number | null
  /** Directory items: the brand's store range. */
  lowCents: number | null
  highCents: number | null
  /** Seller items: in-stock variants, cheapest first. */
  variants: ListVariant[]
  shop: ListShop | null
  tags: ListTag[]
}

/** One item the matcher can find. Built on the server, never sent as is. */
export interface CatalogItem {
  product: Omit<ListProduct, 'tags'>
  /** Stemmed words from the name and brand. */
  nameWords: ReadonlySet<string>
  /** Stemmed words from the product type and department. */
  otherWords: ReadonlySet<string>
  /** Approved stockists at active stores: store id → brand_updated_at. */
  stockists: ReadonlyMap<string, string | null>
  /** The same stockists' rows: store id → row id and report date (407). */
  stockistRows?: ReadonlyMap<string, { id: string; reportedAt: string | null }>
  /** Seller items with pickup: the shop's point. */
  pickupPoint: LatLng | null
  pickup: boolean
}

export interface MatchContext {
  /** The shopper's picked stores. */
  storeIds: ReadonlySet<string>
  /** The shopper's point, for Near You. Null: no Near You. */
  point: LatLng | null
}

/** One line as Cue handed it back. */
export interface LineQuery {
  index: number
  line: string
  phrases: string[]
  vague: boolean
}

export type ListRow =
  | { index: number; line: string; status: 'matched'; options: ListProduct[] }
  | { index: number; line: string; status: 'choices'; question: string; options: ListProduct[] }
  | { index: number; line: string; status: 'not_here'; product: ListProduct }
  | { index: number; line: string; status: 'none' }

// ─── Limits ──────────────────────────────────────────────────────────────────

/** A best match plus up to two swaps. */
export const LIST_OPTIONS = 3
/** Choices offered for a vague line. */
export const LIST_CHOICES = 3
/** Products one search_products call returns. */
export const PRODUCT_SEARCH_RESULTS = 8
/** Half a phrase's words must be found. */
const MATCH_MIN = 0.5
/** A type or department word counts for this much of a name word. */
const OTHER_WEIGHT = 0.6

// ─── Words ───────────────────────────────────────────────────────────────────

/** Words on a list that never name the item: amounts, sizes, articles. */
const LIST_FILLER: ReadonlySet<string> = new Set([
  'a', 'an', 'the', 'of', 'and', 'or', 'for', 'with', 'to', 'my', 'some', 'more', 'extra',
  'lb', 'lbs', 'pound', 'pounds', 'oz', 'ounce', 'ounces', 'g', 'kg', 'ml', 'l',
  'pack', 'packs', 'pk', 'ct', 'count', 'dozen', 'doz', 'bag', 'bags', 'box', 'boxes',
  'bottle', 'bottles', 'jar', 'jars', 'can', 'cans', 'gallon', 'gallons', 'gal', 'qt',
  'quart', 'pint', 'bunch', 'bunches', 'x', 'large', 'small', 'medium', 'big', 'little',
  'black', 'owned', 'blackowned', 'brand', 'brands', 'buy', 'get', 'need', 'pick', 'up',
])

/** A phrase as stemmed search words: amounts, sizes and filler dropped. */
export function listWords(text: string): string[] {
  const out: string[] = []
  for (const w of normalizeQuery(text).split(' ')) {
    if (!w || LIST_FILLER.has(w) || /^\d+$/.test(w) || w.length < 2) continue
    const s = stem(w)
    if (!out.includes(s)) out.push(s)
  }
  return out
}

/** Stemmed words of any text, for building a catalog item. */
export function wordSet(...texts: Array<string | null | undefined>): Set<string> {
  const out = new Set<string>()
  for (const t of texts) {
    if (!t) continue
    for (const w of normalizeQuery(t.replace(/_/g, ' ')).split(' ')) if (w) out.add(stem(w))
  }
  return out
}

/** How well one phrase fits an item: 0 to 1. Needs a word in the name or type. */
export function phraseScore(words: readonly string[], item: Pick<CatalogItem, 'nameWords' | 'otherWords'>): number {
  if (words.length === 0) return 0
  let sum = 0
  let named = false
  for (const w of words) {
    if (item.nameWords.has(w)) {
      sum += 1
      named = true
    } else if (item.otherWords.has(w)) {
      sum += OTHER_WEIGHT
      named = true
    }
  }
  return named ? sum / words.length : 0
}

/** The best score over a line's phrases. */
export function itemScore(phrases: readonly string[], item: Pick<CatalogItem, 'nameWords' | 'otherWords'>): number {
  let best = 0
  for (const p of phrases) best = Math.max(best, phraseScore(listWords(p), item))
  return best
}

// ─── Tags ────────────────────────────────────────────────────────────────────

const TAG_RANK: Record<ListTag['kind'], number> = { in_your_stores: 0, ships: 1, near_you: 2 }

/** Where this shopper can get the item, best first. Empty: out of reach. */
export function tagsFor(item: CatalogItem, ctx: MatchContext): ListTag[] {
  const tags: ListTag[] = []
  for (const [storeId, updated] of item.stockists) {
    if (!ctx.storeIds.has(storeId)) continue
    const row = item.stockistRows?.get(storeId)
    tags.push(
      row
        ? { kind: 'in_your_stores', storeId, brandUpdatedAt: updated, stockistId: row.id, reportedAt: row.reportedAt }
        : { kind: 'in_your_stores', storeId, brandUpdatedAt: updated }
    )
  }
  const p = item.product
  if (p.kind === 'seller' && (p.how === 'ships' || p.how === 'download')) tags.push({ kind: 'ships' })
  if (p.kind === 'seller' && item.pickup && item.pickupPoint && ctx.point) {
    const miles = distanceMiles(ctx.point, item.pickupPoint)
    if (miles <= NEAR_MILES) tags.push({ kind: 'near_you', miles: Math.round(miles * 10) / 10, point: item.pickupPoint })
  }
  return tags.sort((a, b) => TAG_RANK[a.kind] - TAG_RANK[b.kind])
}

export function bestTag(p: Pick<ListProduct, 'tags'>): ListTag | null {
  return p.tags[0] ?? null
}

function withTags(item: CatalogItem, ctx: MatchContext): ListProduct {
  return { ...item.product, tags: tagsFor(item, ctx) }
}

// ─── Matching ────────────────────────────────────────────────────────────────

interface Scored {
  item: CatalogItem
  score: number
}

/** Items that fit the phrases, best score first. */
export function scoreCatalog(phrases: readonly string[], catalog: readonly CatalogItem[]): Scored[] {
  const out: Scored[] = []
  for (const item of catalog) {
    const score = itemScore(phrases, item)
    if (score >= MATCH_MIN) out.push({ item, score })
  }
  return out.sort((a, b) => b.score - a.score || a.item.product.name.localeCompare(b.item.product.name))
}

/** Which kind of {line}? */
export function choiceQuestion(line: string): string {
  return `Which kind of ${line.trim()}?`
}

/**
 * One line's row. The best reachable match first (stores, then ships, then
 * near), then up to two swaps. A vague line with two or more reachable
 * items asks which kind instead; so does a one-word line where two or more
 * items tie at the top (raw lines carry no "vague" flag).
 */
export function matchLine(q: LineQuery, catalog: readonly CatalogItem[], ctx: MatchContext): ListRow {
  const phrases = q.phrases.length > 0 ? q.phrases : [q.line]
  const scored = scoreCatalog(phrases, catalog)
  if (scored.length === 0) return { index: q.index, line: q.line, status: 'none' }

  const tagged = scored.map((s) => ({ ...s, product: withTags(s.item, ctx) }))
  const reachable = tagged
    .filter((s) => s.product.tags.length > 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        TAG_RANK[a.product.tags[0]!.kind] - TAG_RANK[b.product.tags[0]!.kind] ||
        a.product.name.localeCompare(b.product.name)
    )
  if (reachable.length === 0) {
    return { index: q.index, line: q.line, status: 'not_here', product: tagged[0]!.product }
  }

  const top = reachable[0]!.score
  const ties = reachable.filter((s) => s.score === top).length
  const oneWord = listWords(q.line).length === 1
  if ((q.vague && reachable.length >= 2) || (oneWord && ties >= 2)) {
    return {
      index: q.index,
      line: q.line,
      status: 'choices',
      question: choiceQuestion(q.line),
      options: reachable.slice(0, LIST_CHOICES).map((s) => s.product),
    }
  }
  // Among the best fits, the easiest place to get it leads.
  const best = reachable.filter((s) => s.score === top)
  const rest = reachable.filter((s) => s.score !== top)
  best.sort((a, b) => TAG_RANK[a.product.tags[0]!.kind] - TAG_RANK[b.product.tags[0]!.kind])
  return {
    index: q.index,
    line: q.line,
    status: 'matched',
    options: [...best, ...rest].slice(0, LIST_OPTIONS).map((s) => s.product),
  }
}

/**
 * search_products: up to 8 items for some words, optionally one department
 * and one way to get it. Reachable items first.
 */
export function searchCatalog(
  args: { words: readonly string[]; department?: string; how?: 'ships' | 'stores' | 'near' },
  catalog: readonly CatalogItem[],
  ctx: MatchContext
): ListProduct[] {
  const pool = args.department ? catalog.filter((c) => c.product.department === args.department) : catalog
  const want: ListTag['kind'] | null =
    args.how === 'ships' ? 'ships' : args.how === 'stores' ? 'in_your_stores' : args.how === 'near' ? 'near_you' : null
  return scoreCatalog(args.words, pool)
    .map((s) => withTags(s.item, ctx))
    .filter((p) => !want || p.tags.some((t) => t.kind === want))
    .sort((a, b) => (a.tags.length > 0 ? 0 : 1) - (b.tags.length > 0 ? 0 : 1))
    .slice(0, PRODUCT_SEARCH_RESULTS)
}

// ─── Grouping, for the page ──────────────────────────────────────────────────

export type ListGroup = 'stores' | 'ships' | 'near' | 'open'

/** The page's group order (407, round 8b): the stops first, then what ships, then what we don't have. */
export const LIST_GROUP_ORDER: readonly ListGroup[] = ['stores', 'near', 'ships', 'open']

/** The product a row shows now: its pick for a choice row, else its swap index. */
export function currentProduct(row: ListRow, pick: number | undefined): ListProduct | null {
  if (row.status === 'matched') return row.options[(pick ?? 0) % row.options.length] ?? null
  if (row.status === 'choices') return pick === undefined ? null : (row.options[pick] ?? null)
  return null
}

export function groupOf(product: ListProduct | null): ListGroup {
  const tag = product ? bestTag(product) : null
  if (!tag) return 'open'
  return tag.kind === 'in_your_stores' ? 'stores' : tag.kind === 'ships' ? 'ships' : 'near'
}

export interface PlacedItem {
  row: ListRow
  product: ListProduct
}

export interface GroupedList {
  /** One block per store, in the shopper's store order. */
  stores: Array<{ storeId: string; items: PlacedItem[] }>
  ships: PlacedItem[]
  near: PlacedItem[]
  open: ListRow[]
}

/**
 * The rows by where you'll buy them. `picks` holds a swap index (matched) or
 * a chosen option (choices) per line; `removed` lines are left out.
 */
export function groupRows(
  rows: readonly ListRow[],
  picks: Readonly<Record<number, number>>,
  removed: ReadonlySet<number>,
  storeOrder: readonly string[]
): GroupedList {
  const byStore = new Map<string, PlacedItem[]>()
  const out: GroupedList = { stores: [], ships: [], near: [], open: [] }
  for (const row of rows) {
    if (removed.has(row.index)) continue
    const product = currentProduct(row, picks[row.index])
    const group = groupOf(product)
    if (!product || group === 'open') {
      out.open.push(row)
      continue
    }
    if (group === 'ships') out.ships.push({ row, product })
    else if (group === 'near') out.near.push({ row, product })
    else {
      const tag = bestTag(product) as Extract<ListTag, { kind: 'in_your_stores' }>
      const list = byStore.get(tag.storeId) ?? []
      list.push({ row, product })
      byStore.set(tag.storeId, list)
    }
  }
  const order = [...storeOrder, ...[...byStore.keys()].filter((id) => !storeOrder.includes(id))]
  for (const storeId of order) {
    const items = byStore.get(storeId)
    if (items) out.stores.push({ storeId, items })
  }
  return out
}

/** Items in each group. They add up to the lines shown. */
export function groupCounts(g: GroupedList): { stores: number; ships: number; near: number; open: number } {
  return {
    stores: g.stores.reduce((n, s) => n + s.items.length, 0),
    ships: g.ships.length,
    near: g.near.length,
    open: g.open.length,
  }
}

/** Stores and shops to stop at: one per In Your Stores block, one per Near You shop. */
export function stopCount(g: GroupedList): number {
  return g.stores.length + nearStops(g.near).length
}

/**
 * "5 of 6 Found · 2 Stops Near You · 4 Can Ship to You" (407). The found
 * part always shows; stops and ships drop out at 0. Stops count stores, not
 * items.
 */
export function summaryLine(g: GroupedList): string {
  const c = groupCounts(g)
  const total = c.stores + c.ships + c.near + c.open
  const stops = stopCount(g)
  const parts = [`${total - c.open} of ${total} Found`]
  if (stops) parts.push(`${stops} ${stops === 1 ? 'Stop' : 'Stops'} Near You`)
  if (c.ships) parts.push(`${c.ships} Can Ship to You`)
  return parts.join(' · ')
}

/** We Don't Have These Yet shows this many rows before "Show N More". */
export const OPEN_VISIBLE = 2

/** The open rows to draw, and how many wait behind Show N More. */
export function openShown<T>(rows: readonly T[], expanded: boolean): { shown: T[]; more: number } {
  if (expanded || rows.length <= OPEN_VISIBLE) return { shown: [...rows], more: 0 }
  return { shown: rows.slice(0, OPEN_VISIBLE), more: rows.length - OPEN_VISIBLE }
}

/** One Near You shop and the list items it has. */
export interface NearStop {
  shop: ListShop
  miles: number | null
  point: LatLng | null
  items: PlacedItem[]
}

/**
 * Near You by shop, in the 406 order: the fewest stops first (the shop with
 * the most items leads), nearer on a tie. Each item has one shop, so this is
 * the same as 406's greedy cover.
 */
export function nearStops(items: readonly PlacedItem[]): NearStop[] {
  const byShop = new Map<string, NearStop>()
  for (const item of items) {
    const shop = item.product.shop
    if (!shop) continue
    const tag = bestTag(item.product)
    const near = tag?.kind === 'near_you' ? tag : null
    const stop = byShop.get(shop.id) ?? { shop, miles: near?.miles ?? null, point: near?.point ?? null, items: [] }
    stop.items.push(item)
    byShop.set(shop.id, stop)
  }
  return [...byShop.values()].sort(
    (a, b) => b.items.length - a.items.length || (a.miles ?? Infinity) - (b.miles ?? Infinity) || a.shop.name.localeCompare(b.shop.name)
  )
}

/** "2 shops · one cart, one payment" */
export function shipsHeader(items: readonly PlacedItem[]): string {
  const shops = new Set(items.map((i) => i.product.shop?.id ?? i.product.brand)).size
  return `${shops} ${shops === 1 ? 'shop' : 'shops'} · one cart, one payment`
}

/** The variant a Ships to You item adds: the chosen one, else the first in stock. */
export function chosenVariant(product: ListProduct, variantId: string | undefined): ListVariant | null {
  const inStock = product.variants.filter((v) => v.available === null || v.available > 0)
  return inStock.find((v) => v.id === variantId) ?? inStock[0] ?? null
}

/** The Ships to You subtotal, in cents, from the chosen variants. */
export function shipsSubtotal(items: readonly PlacedItem[], variantPicks: Readonly<Record<string, string>>): number {
  let sum = 0
  for (const { product } of items) {
    const v = chosenVariant(product, variantPicks[product.id])
    if (v) sum += v.priceCents
  }
  return sum
}

// ─── The list check's stream (POST /api/cue/list) ────────────────────────────

/**
 * Why a list check didn't run. 'off': Cue or the Shop is off, the kill
 * switch is on or the month's AI budget is spent. 'limited': this visitor's
 * daily checks are used up. 'error': anything else. The list stays either way.
 */
export type ListFallback = 'off' | 'limited' | 'error'

export type ListEvent =
  | { type: 'start'; total: number }
  | { type: 'row'; row: ListRow }
  | { type: 'done' }
  | { type: 'fallback'; reason: ListFallback }

export const LIST_CONTENT_TYPE = 'application/x-ndjson; charset=utf-8'

export function encodeListEvent(event: ListEvent): string {
  return `${JSON.stringify(event)}\n`
}

/** One line of the stream, or null for anything that isn't a list event. */
export function decodeListEvent(line: string): ListEvent | null {
  if (!line.trim()) return null
  try {
    const v = JSON.parse(line) as Record<string, unknown> | null
    if (!v || typeof v !== 'object') return null
    switch (v.type) {
      case 'start':
        return typeof v.total === 'number' ? (v as unknown as ListEvent) : null
      case 'row':
        return v.row && typeof v.row === 'object' ? (v as unknown as ListEvent) : null
      case 'done':
        return { type: 'done' }
      case 'fallback':
        return v.reason === 'off' || v.reason === 'limited' || v.reason === 'error' ? (v as unknown as ListEvent) : null
      default:
        return null
    }
  } catch {
    return null
  }
}
