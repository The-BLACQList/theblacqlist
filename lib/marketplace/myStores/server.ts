import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'

import { zip5 } from '@/lib/geo/usZips'
import type { Database } from '@/lib/supabase/types'

import { NEAR_LIMIT, NEAR_MILES, cleanIds, type MyStore } from './shared'

// =============================================================================
// Ticket 214: My Stores on the server. Every call here runs with the caller's
// own client, so shopper_stores RLS (own rows only) and stockists RLS (approved
// rows on visible products) apply. Nothing here writes or logs the ZIP.
// =============================================================================

type Db = SupabaseClient<Database>

const STORE_COLUMNS = 'id, name, banner, address, city, state, lat, lng' as const

type StoreRow = {
  id: string
  name: string
  banner: string | null
  address: string | null
  city: string | null
  state: string | null
  /** stores_near_zip returns no point; the table reads do. */
  lat?: number | null
  lng?: number | null
}

const toStore = (r: StoreRow): MyStore => ({
  id: r.id,
  name: r.name,
  banner: r.banner,
  address: r.address,
  city: r.city,
  state: r.state,
  ...(r.lat !== undefined ? { lat: r.lat, lng: r.lng ?? null } : {}),
})

const nearSchema = z.object({
  known: z.boolean(),
  stores: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      banner: z.string().nullable(),
      address: z.string().nullable(),
      city: z.string().nullable(),
      state: z.string().nullable(),
      distance_mi: z.number(),
    })
  ),
})

export type NearResult = { ok: true; known: boolean; stores: MyStore[] } | { ok: false; error: string }

/** "Stores Near {zip}": nearest first, each with its distance. */
export async function storesNearZip(db: Db, rawZip: string): Promise<NearResult> {
  const zip = zip5(rawZip)
  if (!zip) return { ok: false, error: 'Enter a 5-digit ZIP code.' }
  const { data, error } = await db.rpc('stores_near_zip', { p_zip: zip, p_miles: NEAR_MILES, p_limit: NEAR_LIMIT })
  if (error) return { ok: false, error: 'We could not look up stores right now. Try again.' }
  const parsed = nearSchema.safeParse(data)
  if (!parsed.success) return { ok: false, error: 'We could not look up stores right now. Try again.' }
  return {
    ok: true,
    known: parsed.data.known,
    stores: parsed.data.stores.map((s) => ({ ...toStore(s), distanceMi: s.distance_mi })),
  }
}

/**
 * Active physical stores among `ids`, in the order given. Used for the
 * signed-out picks (names for the chip and the sheet) and to drop ids that
 * can't be picked before a save.
 */
export async function pickableStores(db: Db, rawIds: unknown): Promise<MyStore[]> {
  const ids = cleanIds(rawIds)
  if (ids.length === 0) return []
  const { data, error } = await db
    .from('stores')
    .select(STORE_COLUMNS)
    .in('id', ids)
    .eq('kind', 'physical')
    .eq('status', 'active')
  if (error || !data) return []
  const byId = new Map(data.map((r) => [r.id, toStore(r)]))
  return ids.flatMap((id) => byId.get(id) ?? [])
}

/** The signed-in shopper's stores, oldest pick first. */
export async function getMyStores(db: Db, userId: string): Promise<MyStore[]> {
  const { data, error } = await db
    .from('shopper_stores')
    .select(`created_at, stores!inner(${STORE_COLUMNS}, kind, status)`)
    .eq('profile_id', userId)
    .order('created_at', { ascending: true })
  if (error) throw new Error('myStores: read failed')
  return (data ?? []).flatMap((r) => {
    const s = r.stores as unknown as (StoreRow & { kind: string; status: string }) | null
    return s && s.kind === 'physical' && s.status === 'active' ? [toStore(s)] : []
  })
}

async function insertPicks(db: Db, userId: string, ids: string[]): Promise<void> {
  if (ids.length === 0) return
  const { error } = await db
    .from('shopper_stores')
    .upsert(
      ids.map((store_id) => ({ profile_id: userId, store_id })),
      { onConflict: 'profile_id,store_id', ignoreDuplicates: true }
    )
  if (error) throw new Error('myStores: save failed')
}

/**
 * Save from the sheet or /account: the shopper's stores become exactly `ids`
 * (ids that can't be picked are dropped). Returns the saved list.
 */
export async function replaceMyStores(db: Db, userId: string, rawIds: unknown): Promise<MyStore[]> {
  const keep = (await pickableStores(db, rawIds)).map((s) => s.id)
  let del = db.from('shopper_stores').delete().eq('profile_id', userId)
  if (keep.length > 0) del = del.not('store_id', 'in', `(${keep.join(',')})`)
  const { error } = await del
  if (error) throw new Error('myStores: save failed')
  await insertPicks(db, userId, keep)
  return getMyStores(db, userId)
}

/** At sign-in: the device's picks join the account's. Nothing is removed. */
export async function mergeMyStores(db: Db, userId: string, rawIds: unknown): Promise<MyStore[]> {
  const add = (await pickableStores(db, rawIds)).map((s) => s.id)
  await insertPicks(db, userId, add)
  return getMyStores(db, userId)
}
