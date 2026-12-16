// Track 3d Save Products (founder pick "mix of b and c", 2026-12-15): the
// bookmark on a Shop card or product page and the Saved Items page. The same
// bookmark the site uses to save a business, so it reads as one action. Pure,
// so the rules are unit-tested.

export type SaveKind = 'seller' | 'directory'

export interface SaveTarget {
  kind: SaveKind
  id: string
}

export const SAVED_ITEMS_PATH = '/account/saved-items'
/** How many saves the bookmark state reads at once. */
export const SAVE_KEYS_LIMIT = 500
/** A signed-out tap waits here until the shopper signs in. */
export const PENDING_SAVE_KEY = 'bq_pending_item_save_v1'
export const PENDING_SAVE_MS = 24 * 60 * 60 * 1000

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function saveKey(t: SaveTarget): string {
  return `${t.kind}:${t.id}`
}

/** A save target from a request body or query, or null when it isn't one. */
export function parseSaveTarget(kind: unknown, id: unknown): SaveTarget | null {
  if (kind !== 'seller' && kind !== 'directory') return null
  if (typeof id !== 'string' || !UUID.test(id)) return null
  return { kind, id: id.toLowerCase() }
}

/** The column a target lives in. */
export function saveColumn(kind: SaveKind): 'product_id' | 'directory_product_id' {
  return kind === 'seller' ? 'product_id' : 'directory_product_id'
}

/** The keys for a shopper's save rows. */
export function keysFromRows(rows: ReadonlyArray<{ product_id: string | null; directory_product_id: string | null }>): string[] {
  return rows.flatMap((r) =>
    r.product_id ? [saveKey({ kind: 'seller', id: r.product_id })] : r.directory_product_id ? [saveKey({ kind: 'directory', id: r.directory_product_id })] : []
  )
}

/** A pending save from storage, or null when missing, broken or older than a day. */
export function readPending(raw: string | null, now: number): SaveTarget | null {
  if (!raw) return null
  try {
    const p = JSON.parse(raw) as { kind?: unknown; id?: unknown; at?: unknown }
    if (typeof p.at !== 'number' || now - p.at > PENDING_SAVE_MS || p.at > now) return null
    return parseSaveTarget(p.kind, p.id)
  } catch {
    return null
  }
}

export function writePending(t: SaveTarget, now: number): string {
  return JSON.stringify({ ...t, at: now })
}

/**
 * Saved items in save order (newest save first, as the rows come), with the
 * count of saves whose item the Shop no longer shows.
 */
export function inSaveOrder<T extends SaveTarget>(
  keys: ReadonlyArray<string>,
  items: ReadonlyArray<T>
): { items: T[]; gone: number } {
  const byKey = new Map(items.map((i) => [saveKey(i), i]))
  const shown: T[] = []
  for (const k of keys) {
    const item = byKey.get(k)
    if (item) shown.push(item)
  }
  return { items: shown, gone: keys.length - shown.length }
}

export function signInHref(returnTo: string): string {
  return `/sign-in?next=${encodeURIComponent(returnTo)}`
}

export const SAVE_COPY = {
  save: (name: string) => `Save ${name}`,
  remove: (name: string) => `Remove ${name} From Saved Items`,
  saved: (name: string) => `${name} saved.`,
  removed: (name: string) => `${name} removed from Saved Items.`,
  failed: 'Couldn’t save. Try again.',
  title: 'Saved Items',
  count: (n: number) => (n === 1 ? '1 Saved Item' : `${n} Saved Items`),
  emptyTitle: 'No Saved Items Yet',
  emptyBody: 'Tap the bookmark on a Shop item to keep it here for later.',
  browse: 'Browse the Shop',
  gone: (n: number) => (n === 1 ? '1 saved item isn’t for sale right now.' : `${n} saved items aren’t for sale right now.`),
  loadFailed: 'Couldn’t Load Saved Items',
  loadFailedBody: 'Something went wrong on our end. Your saves are safe, so check back shortly.',
} as const
