-- =============================================================================
-- Event Services & Entertainment (ticket 322)
-- =============================================================================
-- [Decision — founder, 2026-12-06] The category group "Events & Entertainment"
-- is renamed "Event Services & Entertainment". It holds the businesses hired
-- for an event (DJs, venues, rentals, performers). Dated happenings now live
-- on Discover's own Events tab, and two things called "Events" read as one.
--
-- Display name only. The slug stays `events-entertainment`, so every link,
-- filter, saved search, onboarding interest and Cue rule that reads the slug
-- is unchanged. Nothing in the app matches on the old name.
--
-- Side effects, both from triggers already live (20261213000000_category_reshape):
--   * categories_search_vector_refresh rebuilds the search_vector of every
--     listing in the group and its subcategories (9 on prod, 12 on staging on
--     2026-12-06), so "event services" becomes searchable at once.
--   * categories_depth_guard does not fire: parent_id is not touched.
-- The meaning-search text carries the group name too, so those listings read
-- as stale by hash and re-embed on the next embed run
-- (scripts/ops/embed-listings.ts). Until then the old vector still finds them.
--
-- Safe to re-run: the WHERE matches by slug and the value is fixed.
--
-- Check (expect one row, the new name):
--   SELECT name FROM categories WHERE slug = 'events-entertainment';
--
-- Rollback (DOWN):
--   UPDATE categories SET name = 'Events & Entertainment'
--   WHERE slug = 'events-entertainment';
--   (The same trigger rebuilds the search vectors back.)
-- =============================================================================

UPDATE categories
SET name = 'Event Services & Entertainment'
WHERE slug = 'events-entertainment'
  AND name IS DISTINCT FROM 'Event Services & Entertainment';
