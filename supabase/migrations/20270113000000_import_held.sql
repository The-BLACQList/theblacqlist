-- =============================================================================
-- Ticket 399: import_held, Kept for After Upgrade.
-- =============================================================================
-- What the website import found that the page's plan can't show yet:
--
--   photo       photos past the plan's room          payload {url, alt}
--   social      social links on a plan without them  payload {network, url}
--   faq         questions past the plan's room       payload {question, answer}
--   about_full  the site's whole About when the plan's limit cut it
--                                                    payload {text}
--
-- After an upgrade the owner adds them with one tap (Add What We Kept). The
-- server's plan checks still apply then. A row is deleted once it's added or
-- dismissed.
--
-- item_key makes a second import of the same site update rows rather than
-- add copies: the photo URL, the social network, the question (lowercased),
-- or 'about'.
--
-- RLS: only the page's owner reads, adds or deletes their rows, through the
-- same owner check as listing_documents. There is no update policy; a re-import
-- deletes and re-adds. ON DELETE CASCADE on the listing.
--
-- GATE-DATA: staging with ticket 399; production after the founder's merge OK.
-- The app works without the table: a failed read shows nothing held, and a
-- failed save only skips the keeping. So the order of merge and migration
-- doesn't matter.
-- Idempotent: safe to run twice.
--
-- DOWN (tested in tests/migrations/import-held.test.ts):
--   DROP TABLE IF EXISTS public.import_held;
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.import_held (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id  uuid        NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  kind        text        NOT NULL,
  item_key    text        NOT NULL,
  payload     jsonb       NOT NULL,
  found_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT import_held_kind CHECK (kind IN ('photo', 'social', 'faq', 'about_full')),
  CONSTRAINT import_held_key_len CHECK (char_length(item_key) BETWEEN 1 AND 2048),
  CONSTRAINT import_held_payload_object CHECK (jsonb_typeof(payload) = 'object'),
  CONSTRAINT import_held_payload_size CHECK (pg_column_size(payload) <= 16384),
  CONSTRAINT import_held_one_per_key UNIQUE (listing_id, kind, item_key)
);

ALTER TABLE public.import_held ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "import_held: owner read" ON public.import_held;
CREATE POLICY "import_held: owner read"
  ON public.import_held FOR SELECT TO authenticated
  USING (
    listing_id IN (
      SELECT id FROM public.listings
      WHERE owner_user_id = auth.uid() AND deleted_at IS NULL
    )
  );

DROP POLICY IF EXISTS "import_held: owner insert" ON public.import_held;
CREATE POLICY "import_held: owner insert"
  ON public.import_held FOR INSERT TO authenticated
  WITH CHECK (
    listing_id IN (
      SELECT id FROM public.listings
      WHERE owner_user_id = auth.uid() AND deleted_at IS NULL
    )
  );

DROP POLICY IF EXISTS "import_held: owner delete" ON public.import_held;
CREATE POLICY "import_held: owner delete"
  ON public.import_held FOR DELETE TO authenticated
  USING (
    listing_id IN (
      SELECT id FROM public.listings
      WHERE owner_user_id = auth.uid() AND deleted_at IS NULL
    )
  );

GRANT SELECT, INSERT, DELETE ON public.import_held TO authenticated;
REVOKE ALL ON public.import_held FROM anon;
