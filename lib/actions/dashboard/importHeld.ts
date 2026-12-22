'use server'

import * as Sentry from '@sentry/nextjs'
import { isFeatureEnabled } from '@/lib/env'
import { createClient } from '@/lib/supabase/server'
import { getOwnerSession } from '@/lib/dashboard/guard'
import { cleanHeldItem, MAX_HELD_ITEMS, type HeldItem } from '@/lib/import/held'

// =============================================================================
// Ticket 399: keep and drop what the import found for after an upgrade.
// =============================================================================
// Behind FEATURE_IMPORT_FULL_FILL. The owner's own client writes the rows, so
// RLS (owner only) guards them as well as the check here. Never fails loudly:
// before the migration lands the table is missing, and the import's save
// carries on without keeping anything.
// =============================================================================

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type HoldResult = { ok: true; kept: number } | { ok: false }

async function ownedClient(listingId: unknown) {
  const owner = await getOwnerSession()
  if (!owner || typeof listingId !== 'string' || !UUID_RE.test(listingId)) return null
  const supabase = await createClient()
  const { data } = await supabase
    .from('listings')
    .select('id')
    .eq('id', listingId)
    .eq('owner_user_id', owner.user.id)
    .is('deleted_at', null)
    .maybeSingle()
  return data ? { supabase, listingId } : null
}

/** Keeps the import's locked finds. A second import of the same things updates them. */
export async function holdImportFindsAction(input: { listingId: string; items: unknown[] }): Promise<HoldResult> {
  if (!isFeatureEnabled('importFullFill')) return { ok: false }
  if (!Array.isArray(input?.items) || input.items.length === 0 || input.items.length > MAX_HELD_ITEMS) {
    return { ok: false }
  }
  const items = input.items.map(cleanHeldItem).filter((i): i is HeldItem => i !== null)
  if (items.length === 0) return { ok: false }
  const owned = await ownedClient(input.listingId)
  if (!owned) return { ok: false }

  const rows = items.map((i) => ({
    listing_id: owned.listingId,
    kind: i.kind,
    item_key: i.key,
    payload: i.payload,
    found_at: new Date().toISOString(),
  }))
  // No update policy: the newest import's finds of a kind replace the older
  // ones (photo keys are long URLs, too long to list in one delete).
  await owned.supabase
    .from('import_held' as never)
    .delete()
    .eq('listing_id', owned.listingId)
    .in('kind', [...new Set(items.map((i) => i.kind))])
  const { error } = await owned.supabase.from('import_held' as never).insert(rows as never)
  if (error) {
    Sentry.captureMessage('import_held insert failed', { level: 'warning', extra: { code: error.code } })
    return { ok: false }
  }
  return { ok: true, kept: rows.length }
}

/** Removes kept rows once they're added, or when the owner doesn't want them. */
export async function dropHeldAction(input: { listingId: string; ids: string[] }): Promise<{ ok: boolean }> {
  if (!isFeatureEnabled('importFullFill')) return { ok: false }
  const ids = Array.isArray(input?.ids) ? input.ids.filter((id) => typeof id === 'string' && UUID_RE.test(id)) : []
  if (ids.length === 0 || ids.length > 200) return { ok: false }
  const owned = await ownedClient(input.listingId)
  if (!owned) return { ok: false }
  const { error } = await owned.supabase
    .from('import_held' as never)
    .delete()
    .eq('listing_id', owned.listingId)
    .in('id', ids)
  return { ok: !error }
}
