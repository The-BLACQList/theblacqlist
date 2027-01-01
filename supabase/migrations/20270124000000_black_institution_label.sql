-- =============================================================================
-- The Black Institution label, and Colleges & Universities (ticket 508)
-- =============================================================================
-- Founder 2026-12-31: yes to a "Black Institution" label for historically Black
-- colleges, Black museums, nonprofits and credit unions, which nobody owns
-- privately. Three parts:
--
--   1. listings.ownership_label accepts 'black_institution'.
--   2. Only The BLACQList gives a page that label or takes it away. A signed-in
--      person writes to their own listings row through the API, and the owner
--      guard (20260926000000) does not cover ownership_label. This adds a small
--      trigger for the new value only: owners keep every write they have today.
--      One exception: a job copies its employer's label (postJob.ts), so a job
--      may carry it when the same person owns a published page that has it.
--   3. A Colleges & Universities subcategory under Education & Tutoring. The
--      group's roles are copied, as 20261219000000_creator_crafts does.
--
-- No row changes: existing pages keep their label. Safe before or after the code
-- deploys. Every statement can run again.
--
-- DOWN. Pages with the label must get another one first (the CHECK would refuse
-- them), and pages in the category must move out (category_id is ON DELETE
-- RESTRICT). Decide those by hand, never in bulk:
--   SELECT id, slug FROM listings WHERE ownership_label = 'black_institution';
--   SELECT l.id, l.slug FROM listings l JOIN categories c ON c.id = l.category_id
--    WHERE c.slug = 'colleges-universities';
-- Then:
--   DROP TRIGGER IF EXISTS a1_listings_institution_label_guard ON listings;
--   DROP FUNCTION IF EXISTS listings_institution_label_guard();
--   ALTER TABLE listings DROP CONSTRAINT IF EXISTS listings_ownership_label_check;
--   ALTER TABLE listings ADD CONSTRAINT listings_ownership_label_check
--     CHECK (ownership_label IN ('black_owned', 'ally'));
--   DELETE FROM categories WHERE slug = 'colleges-universities';
-- =============================================================================

-- 1. The value
ALTER TABLE listings DROP CONSTRAINT IF EXISTS listings_ownership_label_check;
ALTER TABLE listings ADD CONSTRAINT listings_ownership_label_check
  CHECK (ownership_label IN ('black_owned', 'ally', 'black_institution'));

-- 2. Who may set it
CREATE OR REPLACE FUNCTION listings_institution_label_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  -- System writers (service_role, definer functions) pass, as in listings_owner_guard.
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  -- Nothing about this label is changing.
  IF TG_OP = 'INSERT' THEN
    IF NEW.ownership_label IS DISTINCT FROM 'black_institution' THEN
      RETURN NEW;
    END IF;
  ELSIF NEW.ownership_label IS NOT DISTINCT FROM OLD.ownership_label
     OR (NEW.ownership_label IS DISTINCT FROM 'black_institution'
         AND OLD.ownership_label IS DISTINCT FROM 'black_institution') THEN
    RETURN NEW;
  END IF;

  -- A job follows its employer's label.
  IF NEW.entity_type = 'job' AND (
    NEW.ownership_label IS DISTINCT FROM 'black_institution'
    OR EXISTS (
      SELECT 1 FROM listings employer
       WHERE employer.owner_user_id = auth.uid()
         AND employer.ownership_label = 'black_institution'
         AND employer.entity_type NOT IN ('event', 'job')
         AND employer.status = 'published'
         AND employer.deleted_at IS NULL
    )
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION USING ERRCODE = '42501',
    MESSAGE = 'This label can only be changed by The BLACQList.';
END;
$$;

DROP TRIGGER IF EXISTS a1_listings_institution_label_guard ON listings;
CREATE TRIGGER a1_listings_institution_label_guard
  BEFORE INSERT OR UPDATE ON listings
  FOR EACH ROW EXECUTE FUNCTION listings_institution_label_guard();

-- 3. The category
INSERT INTO categories (
  id, name, slug, parent_id, display_order, is_active, description,
  default_level, allowed_levels
)
SELECT 'c0000002-0009-0000-0000-000000000010'::uuid, 'Colleges & Universities',
       'colleges-universities', p.id, 10, true,
       'Historically Black colleges and universities.',
       p.default_level, p.allowed_levels
FROM categories p
WHERE p.slug = 'education-tutoring' AND p.parent_id IS NULL
ON CONFLICT (slug) DO NOTHING;
