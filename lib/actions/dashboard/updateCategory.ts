'use server'

import { revalidatePath } from 'next/cache'
import { isFeatureEnabled } from '@/lib/env'
import { createClient } from '@/lib/supabase/server'
import { getOwnerSession } from '@/lib/dashboard/guard'
import { buildEntityUrl } from '@/lib/listings/url'
import { revalidateOwnerEditors } from '@/lib/dashboard/revalidateEditors'
import { assertSubcategory, CATEGORY_UNAVAILABLE } from '@/lib/categories/leaf'
import { isCreatorCategory } from '@/lib/listings/creatorCategories'

// =============================================================================
// Ticket 402: the owner moves their page to the category the import found
// =============================================================================
// The Category row in the import's review sheet saves here, behind
// FEATURE_IMPORT_FULL_FILL. Any active subcategory outside Creators is a
// normal owner choice, so the import's pick is not checked again. The page's
// address has no category in it, so links keep working; the page moves lists.
// Levels stay as they are, as with the admin's Move (reviewCategoryRequest).
// =============================================================================

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type UpdateCategoryState = { success: true; savedAt: string } | { error: string } | null

export async function updateCategoryAction(
  _prev: UpdateCategoryState,
  formData: FormData
): Promise<UpdateCategoryState> {
  if (!isFeatureEnabled('importFullFill')) return { error: CATEGORY_UNAVAILABLE }
  const owner = await getOwnerSession()
  if (!owner) return { error: 'You must be signed in to edit this page.' }

  const listingId = formData.get('listing_id')?.toString().trim() ?? ''
  const categoryId = formData.get('category_id')?.toString().trim() ?? ''
  if (!UUID_RE.test(listingId)) return { error: 'Missing listing ID.' }
  if (!UUID_RE.test(categoryId)) return { error: CATEGORY_UNAVAILABLE }

  const supabase = await createClient()
  const { data: listing } = await supabase
    .from('listings')
    .select('id, slug, status, entity_type, category_id, cities(slug)')
    .eq('id', listingId)
    .eq('owner_user_id', owner.user.id)
    .is('deleted_at', null)
    .maybeSingle()
  if (!listing) return { error: 'Listing not found or you do not have permission to edit it.' }
  // Creators pick from their own categories, on their own path.
  if (listing.entity_type === 'creator' || listing.entity_type === 'job') return { error: CATEGORY_UNAVAILABLE }
  if (listing.category_id === categoryId) return { success: true, savedAt: new Date().toISOString() }

  const check = await assertSubcategory(supabase, categoryId)
  if (!check.ok) return { error: check.error }
  const { data: family, error: familyError } = await supabase
    .from('categories')
    .select('id, slug, parent_id')
    .in('id', [check.category.id, check.category.parent_id as string])
  if (familyError || !family) return { error: CATEGORY_UNAVAILABLE }
  if (isCreatorCategory({ ...check.category, slug: family.find((c) => c.id === check.category.id)?.slug ?? '' }, family)) {
    return { error: CATEGORY_UNAVAILABLE }
  }

  const { error } = await supabase
    .from('listings')
    .update({ category_id: categoryId })
    .eq('id', listingId)
    .eq('owner_user_id', owner.user.id)
  if (error) return { error: 'Failed to save the category. Please try again.' }

  if (listing.status === 'published') {
    const citySlug = (listing.cities as { slug: string } | null)?.slug
    if (citySlug && listing.slug) revalidatePath(buildEntityUrl(listing.entity_type, citySlug, listing.slug))
  }
  revalidateOwnerEditors(listingId)
  return { success: true, savedAt: new Date().toISOString() }
}
