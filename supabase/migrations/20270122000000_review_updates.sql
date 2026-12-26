-- =============================================================================
-- Ticket 478: Add an Update. One update per review.
-- =============================================================================
-- A member whose review is live can add one update, any time later, in words
-- only. It shows under the first review with its own date, and the business can
-- answer it once. The first review and its stars never change.
--
--   review_id           the first review. UNIQUE: one update per review.
--   body                the member's words, 1 to 1,000 characters
--   status              the same five values as reviews. A new or re-sent update
--                       is 'intake' until the team decides.
--   owner_response      the business's one reply to the update
--   owner_responded_at  when it was posted
--   published_at        when it first went live
--   rejection_reason    what the member reads when it isn't published
--
-- Who reads: anyone, but only an update that is live AND whose first review is
-- live, and only the columns granted below. The reason an update was turned
-- down, and who decided, are never readable from a browser.
--
-- Who writes: nobody from a browser. The member's form, the owner's reply and
-- the admin decision all go through the server (service role) after the app has
-- checked who is asking. There is no insert, update or delete policy, and the
-- table's default grants are taken away, so there is no direct path.
--
-- ON DELETE CASCADE from reviews: a deleted review, or a deleted account, takes
-- its update with it.
--
-- GATE-DATA: staging with ticket 478; production on the founder's OK. The app
-- works without it: a failed read hides the whole feature.
-- Idempotent: safe to run twice.
--
-- DOWN (tested in tests/migrations/review-updates.test.ts):
--   DROP TABLE IF EXISTS review_updates;
-- =============================================================================

CREATE TABLE IF NOT EXISTS review_updates (
  id                  uuid        NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  review_id           uuid        NOT NULL UNIQUE REFERENCES reviews(id) ON DELETE CASCADE,
  body                text        NOT NULL
                                  CHECK (char_length(btrim(body)) >= 1 AND char_length(body) <= 1000),
  status              text        NOT NULL DEFAULT 'intake'
                                  CHECK (status IN ('intake', 'pending_approval', 'published', 'rejected', 'removed')),
  owner_response      text        CHECK (owner_response IS NULL OR char_length(owner_response) <= 2000),
  owner_responded_at  timestamptz,
  reviewed_by         uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at         timestamptz,
  published_at        timestamptz,
  rejection_reason    text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS review_updates_waiting_idx
  ON review_updates (created_at) WHERE status = 'intake';

DROP TRIGGER IF EXISTS set_updated_at ON review_updates;
CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON review_updates
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE review_updates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "review_updates: anyone reads live ones" ON review_updates;
CREATE POLICY "review_updates: anyone reads live ones"
  ON review_updates FOR SELECT
  TO anon, authenticated
  USING (
    status = 'published'
    AND EXISTS (
      SELECT 1 FROM reviews r
      WHERE r.id = review_updates.review_id AND r.status = 'published'
    )
  );

REVOKE ALL ON review_updates FROM anon, authenticated;
GRANT SELECT (id, review_id, body, status, owner_response, owner_responded_at, published_at, created_at)
  ON review_updates TO anon, authenticated;
GRANT ALL ON review_updates TO service_role;

COMMENT ON TABLE review_updates IS
  'Ticket 478: one later update per review. Written only by the server; read by anyone once it and its review are live.';
