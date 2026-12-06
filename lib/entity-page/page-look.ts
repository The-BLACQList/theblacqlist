import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'

import type { Database } from '@/lib/supabase/types'
import { familyFor, sectionWords, type PageLook } from './category-sections'
import { chaptersLayoutType } from './chapters-eligibility'
import { canChooseLook, isPageLook } from './look'

/**
 * The look the owner saved for their full page (ticket 325), or null.
 *
 * Its own small query, not part of the page loader, and fail-soft: before
 * migration 20261217000000 the column doesn't exist and PostgREST returns an
 * error, which reads as "nothing saved", so the page shows the suggested
 * look. Whether the plan allows the look is resolveLook's call, not this.
 */
export async function loadPageLook(
  supabase: SupabaseClient<Database>,
  listingId: string
): Promise<string | null> {
  try {
    const { data, error } = await supabase
      .from('listings')
      .select('page_look')
      .eq('id', listingId)
      .maybeSingle()
    if (error || !data) return null
    return data.page_look ?? null
  } catch {
    return null
  }
}

/** What the editor's Page Look panel needs (ticket 325). */
export interface PageLookPanelData {
  /** The saved look, or null (the suggested look shows). */
  saved: PageLook | null
  /** The look the page's category suggests. */
  suggested: PageLook
  /** "Food & Dining": the category group the suggestion is for. */
  categoryName: string
  /** The page's sections, in order: "The Menu", "Hours and Location", "Gallery". */
  sections: string[]
  /** Starter and up. Below, the panel shows the looks locked. */
  canChoose: boolean
}

/**
 * The Page Look panel's data for one listing, or null to hide the panel:
 * events and jobs keep their own pages, and any failed read hides it rather
 * than break the editor. The category's group comes from two plain lookups
 * (see loadCategoryGroupSlug).
 */
export async function loadPageLookPanel(
  supabase: SupabaseClient<Database>,
  listingId: string
): Promise<PageLookPanelData | null> {
  try {
    const { data: row, error } = await supabase
      .from('listings')
      .select('entity_type, location_type, tier, category_id')
      .eq('id', listingId)
      .maybeSingle()
    if (error || !row || !chaptersLayoutType(row.entity_type)) return null

    let categorySlug: string | null = null
    let group: { slug: string; name: string } | null = null
    if (row.category_id) {
      const { data: cat } = await supabase
        .from('categories')
        .select('slug, name, parent_id')
        .eq('id', row.category_id)
        .maybeSingle()
      if (cat) {
        categorySlug = cat.slug
        group = { slug: cat.slug, name: cat.name }
        if (cat.parent_id) {
          const { data: parent } = await supabase
            .from('categories')
            .select('slug, name')
            .eq('id', cat.parent_id)
            .maybeSingle()
          if (parent) group = parent
        }
      }
    }

    const family = familyFor({
      categorySlug,
      groupSlug: group?.slug ?? null,
      entityType: row.entity_type,
    })
    const saved = await loadPageLook(supabase, listingId)
    return {
      saved: isPageLook(saved) ? saved : null,
      suggested: family.look,
      categoryName: group?.name ?? family.name,
      sections: sectionWords(family, row.location_type),
      canChoose: canChooseLook(row.tier),
    }
  } catch {
    return null
  }
}
