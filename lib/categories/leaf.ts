/**
 * Subcategory-only filing (ticket 314).
 *
 * A business, creator or event page is filed on a subcategory ("Restaurants"),
 * never on a top-level group ("Food & Dining"). The one exception is a page
 * whose owner suggested a new category: it waits under the closest group while
 * the request is pending, and the admin decision moves it onto a subcategory.
 * Jobs keep "All {Group}" and are not checked here.
 *
 * The pure checks are client-safe. `assertSubcategory` and `assertTopLevelGroup`
 * take the caller's Supabase client, so they work with the request client and
 * the service client alike, and so does `groupHold`, which keeps a page that
 * still waits on a group from being published or submitted. The database guard
 * comes in ticket 315, once the existing pages on groups are re-filed.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/types'

export interface LeafCandidate {
  parent_id: string | null
  /** Missing means the row came from an active-only list. */
  is_active?: boolean | null
}

/** True for an active subcategory: a row with a parent. */
export function isSubcategory(category: LeafCandidate | null | undefined): boolean {
  return !!category && category.parent_id !== null && category.is_active !== false
}

/** True for an active top-level group: a row with no parent. */
export function isTopLevelGroup(category: LeafCandidate | null | undefined): boolean {
  return !!category && category.parent_id === null && category.is_active !== false
}

/** The message when a page was sent with a group instead of a subcategory. */
export function pickInsideGroupMessage(groupName: string): string {
  return groupName.trim()
    ? `Pick the closest match inside ${groupName.trim()}.`
    : 'Pick the closest match inside that group.'
}

export const CATEGORY_UNAVAILABLE = 'That category is not available. Pick another.'
const CATEGORY_CHECK_FAILED = 'Could not check that category. Please try again.'

/**
 * No level columns here: they are read apart with loadCategoryLevels
 * (lib/listings/levelRows.ts), so a database without the business-levels
 * migration still answers this select.
 */
export interface CategoryRow {
  id: string
  name: string
  parent_id: string | null
}

export type CategoryCheck =
  | { ok: true; category: CategoryRow }
  | { ok: false; reason: 'error' | 'missing' | 'group' | 'subcategory'; error: string }

type Client = SupabaseClient<Database>

async function loadActive(
  supabase: Client,
  categoryId: string
): Promise<{ ok: true; row: CategoryRow } | Extract<CategoryCheck, { ok: false }>> {
  const { data, error } = await supabase
    .from('categories')
    .select('id, name, parent_id, is_active')
    .eq('id', categoryId)
    .maybeSingle()
  if (error) return { ok: false, reason: 'error', error: CATEGORY_CHECK_FAILED }
  if (!data || !data.is_active) return { ok: false, reason: 'missing', error: CATEGORY_UNAVAILABLE }
  const { is_active: _active, ...row } = data
  return { ok: true, row }
}

/** Ok only for an active subcategory. A group comes back with "Pick the closest match inside {Group}." */
export async function assertSubcategory(supabase: Client, categoryId: string): Promise<CategoryCheck> {
  const loaded = await loadActive(supabase, categoryId)
  if (!loaded.ok) return loaded
  if (loaded.row.parent_id === null) {
    return { ok: false, reason: 'group', error: pickInsideGroupMessage(loaded.row.name) }
  }
  return { ok: true, category: loaded.row }
}

/** Ok only for an active top-level group: the home of a new category. */
export async function assertTopLevelGroup(supabase: Client, categoryId: string): Promise<CategoryCheck> {
  const loaded = await loadActive(supabase, categoryId)
  if (!loaded.ok) return loaded
  if (loaded.row.parent_id !== null) {
    return { ok: false, reason: 'subcategory', error: 'A new category goes under a top-level group.' }
  }
  return { ok: true, category: loaded.row }
}

// ── Holding a page that still waits on a group ─────────────────────────────────
// A page saved on a group while its owner's category suggestion is pending must
// not go live (or into review) there. Every path that publishes or submits a
// non-job page calls groupHold first.

/** Shown to the owner on Submit for Review or Publish. A sentence, so not Title Case. */
export const OWNER_GROUP_HOLD =
  "Your page is waiting on its new category. We'll publish it once that's decided."

/** Shown to an admin on Approve or Put Back. */
export const ADMIN_GROUP_HOLD =
  'This page is on a group. Settle its category request first (Add, Move or Decline).'

export type GroupHold = { held: false } | { held: true } | { held: 'error'; error: string }

/**
 * Whether a page must wait because it sits on a top-level group. Jobs keep
 * "All {Group}" and are never held; a page with no category, or one whose
 * category row is gone, is left to the caller's other checks.
 */
export async function groupHold(
  supabase: Client,
  listing: { entity_type: string | null; category_id: string | null }
): Promise<GroupHold> {
  if (listing.entity_type === 'job' || !listing.category_id) return { held: false }
  const { data, error } = await supabase
    .from('categories')
    .select('parent_id')
    .eq('id', listing.category_id)
    .maybeSingle()
  if (error) return { held: 'error', error: CATEGORY_CHECK_FAILED }
  if (!data) return { held: false }
  return data.parent_id === null ? { held: true } : { held: false }
}
