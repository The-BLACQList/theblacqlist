-- =============================================================================
-- Choose Your Look: listings.page_look (ticket 325)
-- =============================================================================
-- A Starter, Growth or Premium owner picks one of three looks for the top of
-- their full page (founder picks 1A and 4A, 2026-12-06):
--
--   cover  Big Cover      one wide cover photo with the name on it
--   split  Side by Side   name, one line and a button beside a photo
--   photo  Photo First    the work up top, the name underneath
--
-- NULL means "nothing picked": the page shows the look its category suggests
-- (lib/entity-page/category-sections.ts). Every existing row stays NULL, so
-- applying this changes no page.
--
-- The plan is checked in the app, not here: below Starter the saved value is
-- ignored, not deleted (lib/entity-page/look.ts resolveLook), so an owner who
-- drops to Free and comes back gets their look back.
--
-- Writes: the owner, through the existing "owners update their own listings"
-- policy (the editor's Save Look, lib/actions/dashboard/setPageLook.ts). No
-- RLS or grant change. Reads: the listing page reads it with its own query,
-- fail-soft, so the code runs before and after this file.
--
-- Cost: ADD COLUMN with no default is a catalog-only change (no rewrite). The
-- CHECK scans listings once to validate (about 800 rows today).
--
-- Safe to re-run: ADD COLUMN IF NOT EXISTS, DROP CONSTRAINT IF EXISTS.
--
-- DOWN (rollback):
--   ALTER TABLE public.listings DROP CONSTRAINT IF EXISTS listings_page_look_check;
--   ALTER TABLE public.listings DROP COLUMN IF EXISTS page_look;
-- After a rollback with ticket 325's code still live, every page shows its
-- suggested look and Save Look says it couldn't save. Picks made before the
-- rollback are lost with the column.
-- =============================================================================

ALTER TABLE public.listings
  ADD COLUMN IF NOT EXISTS page_look text NULL;

ALTER TABLE public.listings
  DROP CONSTRAINT IF EXISTS listings_page_look_check;

ALTER TABLE public.listings
  ADD CONSTRAINT listings_page_look_check
  CHECK (page_look IN ('cover', 'split', 'photo'));

COMMENT ON COLUMN public.listings.page_look IS
  'Ticket 325: the full page look the owner picked (cover = Big Cover, split = Side by Side, photo = Photo First). NULL = the category''s suggested look. Ignored below Starter, never deleted.';
