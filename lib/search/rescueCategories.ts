// The active categories the grid rescue matches words against (ticket 317).
// Server side; kept apart from lib/search/rescue.ts so that one stays pure.

import type { SupabaseClient } from '@supabase/supabase-js'

import type { AssistCategory } from '@/lib/search/assist'

/** Null when the read fails: the category rescue is then skipped. */
export async function loadRescueCategories(
  supabase: SupabaseClient
): Promise<AssistCategory[] | null> {
  try {
    const { data, error } = await supabase
      .from('categories')
      .select('id, name, slug, parent_id')
      .eq('is_active', true)
    if (error || !data) return null
    type Row = { id: string; name: string | null; slug: string | null; parent_id: string | null }
    return (data as Row[])
      .filter((c): c is Row & { name: string; slug: string } => !!c.name && !!c.slug)
      .map((c) => ({ id: c.id, name: c.name, slug: c.slug, parentId: c.parent_id }))
  } catch {
    return null
  }
}
