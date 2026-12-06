import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'

import type { Database } from '@/lib/supabase/types'

/**
 * The slug of a category's group (its parent), for the full page's sections
 * (ticket 324). Listings sit on subcategories since 20261215000000, and the
 * page loader only carries the listing's own category.
 *
 * Two plain lookups, no self-embed: a hinted embed from categories to itself
 * fails in PostgREST (see lib/actions/listings/createListing.ts). Fail-soft:
 * any error returns null, and the page falls back to the subcategory and the
 * listing type (familyFor), never to an error page.
 */
export async function loadCategoryGroupSlug(
  supabase: SupabaseClient<Database>,
  categorySlug: string | null | undefined
): Promise<string | null> {
  if (!categorySlug) return null
  try {
    const { data: cat, error } = await supabase
      .from('categories')
      .select('parent_id')
      .eq('slug', categorySlug)
      .maybeSingle()
    if (error || !cat) return null
    // A listing still on a group: the group is its own category.
    if (!cat.parent_id) return categorySlug
    const { data: parent, error: parentError } = await supabase
      .from('categories')
      .select('slug')
      .eq('id', cat.parent_id)
      .maybeSingle()
    if (parentError || !parent) return null
    return parent.slug
  } catch {
    return null
  }
}
