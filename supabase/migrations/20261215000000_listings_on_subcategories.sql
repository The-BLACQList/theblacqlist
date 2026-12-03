-- =============================================================================
-- Listings live on subcategories (ticket 315)
-- =============================================================================
-- A published or in-review listing must sit on a subcategory, never on a
-- top-level group ("Food & Dining", "Arts & Culture"). Ticket 314 keeps the
-- app from publishing or submitting a page on a group; this trigger is the
-- same rule in the database, for every writer (admin tools, ops scripts,
-- seeders, service-role code).
--
-- APPLY ORDER. Run this file on a database only AFTER the ticket 315 re-file
-- (scripts/ops/apply-subcategories.ts --emit-sql, the APPLY run) has run on
-- that same database and the check query below returns 0. The trigger does
-- not touch rows that are already there, but once it is on, a listing still
-- on a group can't be published again, approved from review, or moved to
-- another group, until it is given a subcategory.
--
--   SELECT count(*) FROM listings l JOIN categories c ON c.id = l.category_id
--   WHERE c.parent_id IS NULL AND l.entity_type <> 'job'
--     AND l.status IN ('published', 'pending') AND l.deleted_at IS NULL;
--
-- The rule:
--   * entity_type <> 'job' (a job posting is filed on a group on purpose);
--   * status published or pending (pending = in review). Draft, unpublished,
--     rejected, archived and the rest may wait on a group, with a category
--     request (ticket 314);
--   * the category's parent_id IS NULL means it is a group: refused.
--
-- When it runs: BEFORE INSERT, and BEFORE UPDATE OF status, category_id only.
-- Any other update (views, scores, search_vector, ticket 313's rename refresh,
-- an owner editing the text of an old row) does not fire it. An UPDATE that
-- lists status or category_id but leaves both unchanged passes too, so an edit
-- form that re-sends every column keeps working on an old row.
--
-- Safe to re-run: CREATE OR REPLACE and DROP TRIGGER IF EXISTS.
--
-- Rollback:
--   DROP TRIGGER IF EXISTS listings_on_subcategory_guard ON public.listings;
--   DROP FUNCTION IF EXISTS public.listings_on_subcategory_guard();
-- =============================================================================

CREATE OR REPLACE FUNCTION public.listings_on_subcategory_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  group_name text;
BEGIN
  IF NEW.entity_type = 'job' OR NEW.status NOT IN ('published', 'pending') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE'
     AND NEW.status IS NOT DISTINCT FROM OLD.status
     AND NEW.category_id IS NOT DISTINCT FROM OLD.category_id THEN
    RETURN NEW;
  END IF;

  SELECT c.name INTO group_name
  FROM categories c
  WHERE c.id = NEW.category_id AND c.parent_id IS NULL;

  IF FOUND THEN
    RAISE EXCEPTION
      'Listing "%" is filed on the group "%", not a subcategory. A published or in-review listing must be on a subcategory: pick one inside "%" (or another group).',
      NEW.name, group_name, group_name
      USING ERRCODE = 'check_violation',
            HINT = 'Set category_id to a subcategory (a category with a parent), or keep the listing as a draft until one fits.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS listings_on_subcategory_guard ON public.listings;
CREATE TRIGGER listings_on_subcategory_guard
  BEFORE INSERT OR UPDATE OF status, category_id ON public.listings
  FOR EACH ROW
  EXECUTE FUNCTION public.listings_on_subcategory_guard();
