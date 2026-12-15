import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'

import { loadShopCatalog } from '@/lib/ai/cue/shopData'
import type { CatalogItem } from '@/lib/ai/cue/shopList'
import { createServiceClient } from '@/lib/supabase/server'
import type { Database, Json } from '@/lib/supabase/types'

import {
  readItems,
  readSnapshot,
  SAVED_LISTS_MAX,
  type ListSnapshot,
  type SavedListBrief,
  type SavedListItem,
  type SavedListSummary,
} from './shared'
import { cartVariants, notAvailableLines, sinceCounts, snapshotOf } from './since'

// =============================================================================
// Ticket 219: Saved Lists on the server. Every read and write goes through the
// shopper's own client, so RLS (owner only) applies; the profile id is also
// matched here so a policy slip can't widen it. The catalog is read with the
// service client, exactly as Shop My List reads it (public fields only).
//
// Nothing here logs a list's lines or items: a saved list shows what someone
// buys.
// =============================================================================

type Db = SupabaseClient<Database>

export class SavedListsError extends Error {
  constructor(public readonly code: 'FULL' | 'NOT_FOUND' | 'FAILED') {
    super(`savedLists: ${code}`)
    this.name = 'SavedListsError'
  }
}

const COLUMNS = 'id, name, items, repeat_day, last_shopped_at, last_snapshot, remind, seen_snapshot'

type Row = Pick<
  Database['public']['Tables']['shopping_lists']['Row'],
  'id' | 'name' | 'items' | 'repeat_day' | 'last_shopped_at' | 'last_snapshot' | 'remind' | 'seen_snapshot'
>

/** The catalog, or null when it can't be read: the lists still show, without a Since line. */
export async function catalogOrNull(): Promise<CatalogItem[] | null> {
  try {
    return await loadShopCatalog(createServiceClient())
  } catch {
    return null
  }
}

/**
 * Ticket 364: new options since the shopper last opened Your Saved Lists, or
 * since they last shopped it when they haven't opened it since. null when
 * there is nothing to compare with.
 */
export function newSinceSeen(row: Row, items: readonly SavedListItem[], catalog: readonly CatalogItem[]): number | null {
  const seen = readSnapshot(row.seen_snapshot) ?? readSnapshot(row.last_snapshot)
  return seen ? sinceCounts(seen, items, catalog).newOptions : null
}

export function summarize(
  row: Row,
  catalog: readonly CatalogItem[] | null,
  { habits = false }: { habits?: boolean } = {}
): SavedListSummary {
  const items = readItems(row.items)
  const snapshot = readSnapshot(row.last_snapshot)
  const gone = catalog ? notAvailableLines(items, catalog) : items.map(() => false)
  return {
    id: row.id,
    name: row.name,
    items,
    lines: items.map((item, i) => ({ text: item.text, notAvailable: gone[i] ?? false })),
    repeatDay: row.repeat_day,
    lastShoppedAt: row.last_shopped_at,
    since: catalog && snapshot && row.last_shopped_at ? sinceCounts(snapshot, items, catalog) : null,
    sellerLines: items.filter((i) => i.chosen_kind === 'seller').length,
    remind: row.remind === true,
    newSinceSeen: habits && catalog ? newSinceSeen(row, items, catalog) : null,
  }
}

const sameSnapshot = (a: ListSnapshot | null, b: ListSnapshot) =>
  a !== null && a.items.join() === b.items.join() && a.stores.join() === b.stores.join()

/**
 * Ticket 364: the shopper has now seen what each list matches today, so the
 * next visit counts from here. Only lists whose matches changed are written.
 * A failed write is quiet: the strip shows again next time, nothing worse.
 */
async function markSeen(db: Db, userId: string, list: readonly Row[], catalog: readonly CatalogItem[]): Promise<void> {
  const now = new Date().toISOString()
  await Promise.allSettled(
    list.flatMap((row) => {
      const today = snapshotOf(readItems(row.items), catalog)
      if (sameSnapshot(readSnapshot(row.seen_snapshot), today)) return []
      return [
        db
          .from('shopping_lists')
          .update({ seen_snapshot: today as unknown as Json, seen_at: now })
          .eq('id', row.id)
          .eq('profile_id', userId),
      ]
    })
  )
}

async function rows(db: Db, userId: string): Promise<Row[]> {
  const { data, error } = await db
    .from('shopping_lists')
    .select(COLUMNS)
    .eq('profile_id', userId)
    .order('created_at', { ascending: false })
    .limit(SAVED_LISTS_MAX)
  if (error) throw new SavedListsError('FAILED')
  return data ?? []
}

async function one(db: Db, userId: string, id: string): Promise<Row> {
  const { data, error } = await db
    .from('shopping_lists')
    .select(COLUMNS)
    .eq('id', id)
    .eq('profile_id', userId)
    .maybeSingle()
  if (error) throw new SavedListsError('FAILED')
  if (!data) throw new SavedListsError('NOT_FOUND')
  return data
}

/**
 * The account page: every list with its Since line. One catalog read, no Cue
 * call. With the habits flag on (ticket 364) each list also counts what is new
 * since the last visit, and this visit becomes the new mark.
 */
export async function getSavedLists(
  db: Db,
  userId: string,
  { habits = false }: { habits?: boolean } = {}
): Promise<SavedListSummary[]> {
  const [list, catalog] = await Promise.all([rows(db, userId), catalogOrNull()])
  const out = list.map((r) => summarize(r, catalog, { habits }))
  if (habits && catalog) await markSeen(db, userId, list, catalog)
  return out
}

/** The 215 card: names and counts only. */
export async function getSavedListBriefs(db: Db, userId: string): Promise<SavedListBrief[]> {
  return (await rows(db, userId)).map((r) => ({ id: r.id, name: r.name, itemCount: readItems(r.items).length }))
}

/** Shopping a list counts as looking at it too (ticket 364). */
function shopped(items: readonly SavedListItem[], catalog: readonly CatalogItem[] | null) {
  const now = new Date().toISOString()
  const snapshot = catalog ? (snapshotOf(items, catalog) as unknown as Json) : null
  return {
    last_shopped_at: now,
    last_snapshot: snapshot,
    ...(snapshot ? { seen_snapshot: snapshot, seen_at: now } : {}),
  }
}

/** Saved right after a check on Shop My List, so it counts as shopped now. */
export async function createSavedList(
  db: Db,
  userId: string,
  input: { name: string; items: SavedListItem[] }
): Promise<SavedListBrief> {
  const { count, error: countError } = await db
    .from('shopping_lists')
    .select('id', { count: 'exact', head: true })
    .eq('profile_id', userId)
  if (countError) throw new SavedListsError('FAILED')
  if ((count ?? 0) >= SAVED_LISTS_MAX) throw new SavedListsError('FULL')

  const catalog = await catalogOrNull()
  const { data, error } = await db
    .from('shopping_lists')
    .insert({
      profile_id: userId,
      name: input.name,
      items: input.items as unknown as Json,
      ...shopped(input.items, catalog),
    })
    .select('id, name')
    .single()
  if (error || !data) throw new SavedListsError('FAILED')
  return { id: data.id, name: data.name, itemCount: input.items.length }
}

/**
 * Rename, set the Weekly label, or replace the lines (Update Saved List,
 * after shopping it again: a fresh snapshot goes with new lines).
 */
export async function updateSavedList(
  db: Db,
  userId: string,
  id: string,
  patch: { name?: string; repeatDay?: number | null; items?: SavedListItem[]; remind?: boolean }
): Promise<SavedListBrief> {
  const change: Database['public']['Tables']['shopping_lists']['Update'] = { updated_at: new Date().toISOString() }
  if (patch.name !== undefined) change.name = patch.name
  if (patch.repeatDay !== undefined) {
    change.repeat_day = patch.repeatDay
    change.repeat_label = patch.repeatDay === null ? null : 'weekly'
  }
  if (patch.remind !== undefined) change.remind = patch.remind
  // No day, no reminder (ticket 364; the shopping_lists_remind CHECK holds it).
  if (patch.repeatDay === null) change.remind = false
  if (patch.items !== undefined) {
    change.items = patch.items as unknown as Json
    Object.assign(change, shopped(patch.items, await catalogOrNull()))
  }
  const { data, error } = await db
    .from('shopping_lists')
    .update(change)
    .eq('id', id)
    .eq('profile_id', userId)
    .select('id, name, items')
    .maybeSingle()
  if (error) throw new SavedListsError('FAILED')
  if (!data) throw new SavedListsError('NOT_FOUND')
  return { id: data.id, name: data.name, itemCount: readItems(data.items).length }
}

export async function deleteSavedList(db: Db, userId: string, id: string): Promise<void> {
  const { data, error } = await db
    .from('shopping_lists')
    .delete()
    .eq('id', id)
    .eq('profile_id', userId)
    .select('id')
  if (error) throw new SavedListsError('FAILED')
  if (!data || data.length === 0) throw new SavedListsError('NOT_FOUND')
}

/**
 * Shop This List Again: marks it shopped now with a fresh snapshot and hands
 * back the lines. The check itself runs on Shop My List, against its own
 * daily limit.
 */
export async function shopSavedList(
  db: Db,
  userId: string,
  id: string
): Promise<{ id: string; name: string; items: SavedListItem[] }> {
  const row = await one(db, userId, id)
  const items = readItems(row.items)
  const { error } = await db
    .from('shopping_lists')
    .update({ ...shopped(items, await catalogOrNull()), updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('profile_id', userId)
  if (error) throw new SavedListsError('FAILED')
  return { id: row.id, name: row.name, items }
}

/** Add List to Cart: the variants to add, and how many lines were skipped. */
export async function savedListCart(
  db: Db,
  userId: string,
  id: string
): Promise<{ variantIds: string[]; notAvailable: number }> {
  const row = await one(db, userId, id)
  const catalog = await catalogOrNull()
  if (!catalog) throw new SavedListsError('FAILED')
  return cartVariants(readItems(row.items), catalog)
}
