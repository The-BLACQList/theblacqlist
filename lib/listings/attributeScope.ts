/**
 * Attribute groups that belong to some categories only (ticket 316).
 *
 * [Decision — founder, 2026-12-03] Restaurants stays one category; people
 * narrow it with a Cuisine filter, shown for Food & Dining (food-dining and its
 * children) only. A restaurant can have several cuisines.
 *
 * `applies_to` on attribute_groups scopes a group by entity type (the creator
 * groups, ticket 132). Every imported listing is `business`, so a cuisine group
 * cannot be scoped that way: it is scoped by category instead, here, by
 * top-level category slug. A group not in the map is unscoped and shows as
 * before.
 *
 * Pure and client-safe: Discover's sidebar, the owner editor, the editor's
 * loader and the save action all read the same map.
 */

import { TYPE_CATEGORY_SLUGS } from '@/lib/listings/type-shortcuts'
import type { EntityType } from '@/types'

/** Group slug → the top-level category slugs it belongs to. Each brings its children. */
export const GROUP_CATEGORY_SCOPE: Readonly<Record<string, readonly string[]>> = {
  cuisine: ['food-dining'],
}

/**
 * Category-scoped groups that sit outside the plan's detail limit, like the
 * creator groups (ticket 132): they say what the place is, not what it offers,
 * so a Free restaurant can name its cuisines and still pick 3 amenities.
 */
export const PLAN_FREE_SCOPED_GROUPS: readonly string[] = ['cuisine']

export function isCategoryScopedGroup(groupSlug: string): boolean {
  return Object.prototype.hasOwnProperty.call(GROUP_CATEGORY_SCOPE, groupSlug)
}

export function isPlanFreeScopedGroup(groupSlug: string): boolean {
  return PLAN_FREE_SCOPED_GROUPS.includes(groupSlug)
}

export interface CategoryRef {
  id: string
  slug: string
  parent_id: string | null
}

/**
 * The top-level slug for a category, found by id or slug: its own slug when it
 * is a parent, its parent's when it is a child. Null when it is not in the list.
 * The tree is two levels deep.
 */
export function topCategorySlug(
  categories: readonly CategoryRef[],
  match: { id?: string | null; slug?: string | null }
): string | null {
  const node = match.id
    ? categories.find((c) => c.id === match.id)
    : match.slug
      ? categories.find((c) => c.slug === match.slug)
      : undefined
  if (!node) return null
  if (!node.parent_id) return node.slug
  return categories.find((c) => c.id === node.parent_id)?.slug ?? null
}

/** The top-level slugs a Type shortcut stands for ("restaurant" → food-dining). */
function typeTopSlugs(type: string | null | undefined): readonly string[] {
  if (!type) return []
  return TYPE_CATEGORY_SLUGS[type as EntityType] ?? []
}

/**
 * Whether a group fits a top-level category, or a type that maps to one.
 * Unscoped groups always fit.
 */
export function groupFitsCategory(
  groupSlug: string,
  where: { topCategorySlug: string | null; type?: string | null }
): boolean {
  const allowed = GROUP_CATEGORY_SCOPE[groupSlug]
  if (!allowed) return true
  if (where.topCategorySlug && allowed.includes(where.topCategorySlug)) return true
  return typeTopSlugs(where.type).some((s) => allowed.includes(s))
}

/**
 * The groups Discover's sidebar shows. A scoped group shows when the picked
 * category is under one of its parents, when the Type shortcut maps to one
 * (Restaurants → Food & Dining), or when one of its values is already picked,
 * so a visitor can always see and clear what they chose (the same rule the
 * Level section and the category tree follow). With no category it stays
 * hidden: fifteen cuisines on an unfiltered directory would crowd the panel.
 */
export function discoverGroups<G extends { slug: string; values: readonly { slug: string }[] }>(
  groups: readonly G[],
  where: {
    categorySlug: string | null
    type: string | null
    categories: readonly CategoryRef[]
    selectedAttrSlugs: readonly string[]
  }
): G[] {
  const top = where.categorySlug ? topCategorySlug(where.categories, { slug: where.categorySlug }) : null
  return groups.filter(
    (g) =>
      groupFitsCategory(g.slug, { topCategorySlug: top, type: where.type }) ||
      g.values.some((v) => where.selectedAttrSlugs.includes(v.slug))
  )
}

/**
 * The Cuisine group when Discover should lead with it (ticket 460): Food &
 * Dining, one of its kinds, or the Restaurants collection. Null elsewhere, and
 * null when the group is missing or empty. A cuisine picked with no food
 * category keeps its plain section in All Filters (discoverGroups).
 */
export function leadCuisineGroup<G extends { slug: string; values: readonly { slug: string }[] }>(
  groups: readonly G[],
  where: { categorySlug: string | null; type: string | null; categories: readonly CategoryRef[] }
): G | null {
  const group = groups.find((g) => g.slug === 'cuisine')
  if (!group || group.values.length === 0) return null
  const top = where.categorySlug ? topCategorySlug(where.categories, { slug: where.categorySlug }) : null
  // A picked category says more than the collection: Beauty inside an old
  // Restaurants link is Beauty.
  const type = where.categorySlug ? null : where.type
  return groupFitsCategory(group.slug, { topCategorySlug: top, type }) ? group : null
}

/**
 * The picked attribute values to keep when the category changes (ticket 460).
 * Moving to a category a scoped group does not fit drops that group's picks:
 * Caribbean left on under Beauty would empty the list. Clearing the category
 * keeps them, since Caribbean across the whole directory still means something.
 */
export function attrsForCategory(
  selectedAttrSlugs: readonly string[],
  nextCategorySlug: string,
  where: {
    groups: readonly { slug: string; values: readonly { slug: string }[] }[]
    categories: readonly CategoryRef[]
  }
): string[] {
  if (!nextCategorySlug) return [...selectedAttrSlugs]
  const top = topCategorySlug(where.categories, { slug: nextCategorySlug })
  const dropped = new Set(
    where.groups
      .filter((g) => !groupFitsCategory(g.slug, { topCategorySlug: top }))
      .flatMap((g) => g.values.map((v) => v.slug))
  )
  return selectedAttrSlugs.filter((s) => !dropped.has(s))
}

/** The groups an owner can edit on a page in this category, or of this type. */
export function listingGroups<G extends { slug: string }>(
  groups: readonly G[],
  where: { topCategorySlug: string | null; entityType: string | null | undefined }
): G[] {
  return groups.filter((g) =>
    groupFitsCategory(g.slug, { topCategorySlug: where.topCategorySlug, type: where.entityType })
  )
}
