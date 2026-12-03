// =============================================================================
// Retired category slugs (ticket 313)
// =============================================================================
// Ticket 313 folded seventeen subcategories into the one that does the same
// job. The retired rows stay in the database with is_active = false, so ids
// hold, but nothing shows them. Old links and saved searches still carry the
// slugs, so every place a category slug comes in from a URL maps it here first:
// resolveFacetParams (discover, /api/search, queryListings) and the city
// category page, which sends a permanent redirect.
//
// Keep in step with PART 3 of supabase/migrations/20261213000000_category_reshape.sql.
// =============================================================================

export const RETIRED_CATEGORY_SLUGS: Readonly<Record<string, string>> = Object.freeze({
  'tax-services': 'accounting-tax-preparation',
  'family-photography': 'portrait-photography',
  'content-creation': 'content-creation-reels',
  'branding-marketing': 'brand-strategy',
  'app-mobile-development': 'software-development',
  'mental-behavioral-health': 'mental-health-therapy',
  'family-counseling': 'mental-health-therapy',
  'tutoring-educational-support': 'academic-tutoring',
  'early-childhood-education': 'childcare-centers',
  'youth-programs': 'after-school-programs',
  'art-instruction-workshops': 'art-classes',
  'catering-bar-service': 'catering-events-food',
  'books-media-retail': 'bookstores',
  'organic-natural-products': 'health-wellness-products',
  'mens-grooming': 'barber-shops',
  'resume-interview-coaching': 'career-coaching',
  'mobile-mechanic': 'auto-repair-mechanics',
})

/** True when the slug is one ticket 313 retired. */
export function isRetiredCategorySlug(slug: string): boolean {
  return Object.prototype.hasOwnProperty.call(RETIRED_CATEGORY_SLUGS, slug)
}

/**
 * The slug to use for a category slug that came in from outside: the kept
 * slug for a retired one, anything else unchanged.
 */
export function resolveCategorySlug(slug: string): string {
  return isRetiredCategorySlug(slug) ? (RETIRED_CATEGORY_SLUGS[slug] as string) : slug
}
