-- =============================================================================
-- Account Standing: Restrict and Ban (ticket 303)
-- =============================================================================
-- Founder rules of 2026-12-01 (Community Guidelines, ticket 299):
--   * Racist or discriminatory language or behavior: the account is BANNED.
--     Can't sign in, pages, reviews, replies and messages hidden, pages marked
--     do-not-re-add, paid plan cancelled with no refund, data kept as evidence.
--   * Behavior against the goal of uplifting Black-owned businesses: the
--     account is RESTRICTED. Can't post anything new; pages stay live but
--     leave Discover, search and the map until it is lifted.
--   * A person always decides. Nothing here runs on its own: reports and checks
--     only flag. Every change is one transaction with its own audit row.
--   * One appeal by replying to the email within 14 days (appeal_until).
--
-- What this adds:
--   1. account_standing: one row per account that is (or was) restricted or
--      banned. Service role only, like messaging_suspensions: profiles RLS lets
--      people update their own row, so standing can't live there.
--   2. account_can_post(uid): false while a standing is in force. Used by
--      RESTRICTIVE insert rules on listings, reviews, media_attachments,
--      listing_posts and claims, as a backstop behind the app's own check
--      (lib/account/standing.ts). Messages and conversations are written only
--      by the server, so the app check is the rule there.
--   3. listings.discover_hold: true while the owner is restricted. Search,
--      Discover and the map leave these out; the page itself stays reachable.
--   4. messages.hidden_at: set on a banned person's messages. The participant
--      read rule leaves them out; admins still see them (evidence).
--   5. 'conduct' as a page-hide reason, so a ban hides pages through the same
--      admin_hide_page() as ticket 284, with the do-not-re-add mark.
--   6. moderation_queue gains 'photo_report' (ticket 300) and 'review_report'
--      (this ticket). Same list as 20261210000000_real_photos.sql, so either
--      migration can run first.
--   7. admin_restrict_account(), admin_ban_account(), admin_lift_standing(),
--      admin_standing_appeal_received(), admin_end_sessions().
--
-- Reads and writes no account when it is applied. Safe to run twice. Works with
-- the code before ticket 303, so it can be applied first.
--
-- Down:
--   DROP FUNCTION IF EXISTS public.admin_end_sessions(uuid);
--   DROP FUNCTION IF EXISTS public.admin_standing_appeal_received(uuid, uuid);
--   DROP FUNCTION IF EXISTS public.admin_lift_standing(uuid, uuid, text);
--   DROP FUNCTION IF EXISTS public.admin_ban_account(uuid, uuid, text, text, uuid);
--   DROP FUNCTION IF EXISTS public.admin_restrict_account(uuid, uuid, text, text, uuid);
--   DROP POLICY IF EXISTS "account standing: can post" ON public.listings;
--   DROP POLICY IF EXISTS "account standing: can post" ON public.reviews;
--   DROP POLICY IF EXISTS "account standing: can update" ON public.reviews;
--   DROP TRIGGER IF EXISTS a2_listings_standing_guard ON public.listings;
--   DROP FUNCTION IF EXISTS public.listings_standing_guard();
--   DROP POLICY IF EXISTS "account standing: can post" ON public.media_attachments;
--   DROP POLICY IF EXISTS "account standing: can post" ON public.listing_posts;
--   DROP POLICY IF EXISTS "account standing: can post" ON public.claims;
--   DROP FUNCTION IF EXISTS public.account_can_post(uuid);
--   messages read rule: re-run "messages: participant select" from 20261113000002.
--   ALTER TABLE public.messages DROP COLUMN IF EXISTS hidden_at;
--   ALTER TABLE public.listings DROP COLUMN IF EXISTS discover_hold;
--   admin_hide_page: re-run its CREATE OR REPLACE from 20261207000000
--     (first: DELETE FROM page_do_not_re_add WHERE reason = 'conduct', or
--     re-adding the old CHECK fails).
--   page_do_not_re_add reason CHECK: re-add without 'conduct'.
--   moderation_queue CHECK: keep 'photo_report' if 20261210000000 is applied.
--   DROP TABLE IF EXISTS public.account_standing;  -- loses the standings
-- =============================================================================


-- ─── 1. Standing ─────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.account_standing (
  user_id            uuid        NOT NULL PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  status             text        NOT NULL CHECK (status IN ('restricted', 'banned')),
  reason_code        text        NOT NULL
                                 CHECK (reason_code IN ('hate_or_discrimination', 'against_mission', 'other')),
  note               text        NOT NULL CHECK (char_length(btrim(note)) BETWEEN 1 AND 1000),
  set_by             uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  set_at             timestamptz NOT NULL DEFAULT now(),
  appeal_until       timestamptz NOT NULL,
  appeal_received_at timestamptz,
  lifted_at          timestamptz,
  lifted_by          uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  queue_item_id      uuid        REFERENCES public.moderation_queue(id) ON DELETE SET NULL
);

COMMENT ON TABLE public.account_standing IS
  'Ticket 303: restricted or banned accounts. In force while lifted_at IS NULL. One row per account; the history is in admin_audit_log. Service role only.';

CREATE INDEX IF NOT EXISTS account_standing_in_force_idx
  ON public.account_standing (status) WHERE lifted_at IS NULL;

ALTER TABLE public.account_standing ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.account_standing FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.account_standing TO service_role;


-- ─── 2. May this account post? ───────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.account_can_post(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT NOT EXISTS (
    SELECT 1 FROM account_standing s
    WHERE s.user_id = p_user_id AND s.lifted_at IS NULL
  );
$$;

-- RESTRICTIVE: ANDed with the existing insert rules, which stay as they are.
DROP POLICY IF EXISTS "account standing: can post" ON public.listings;
CREATE POLICY "account standing: can post" ON public.listings
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (public.account_can_post(auth.uid()));

DROP POLICY IF EXISTS "account standing: can post" ON public.reviews;
CREATE POLICY "account standing: can post" ON public.reviews
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (public.account_can_post(auth.uid()));

-- Owner replies are written with an UPDATE ("owner_can_respond_to_reviews").
DROP POLICY IF EXISTS "account standing: can update" ON public.reviews;
CREATE POLICY "account standing: can update" ON public.reviews
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (true)
  WITH CHECK (public.account_can_post(auth.uid()));

DROP POLICY IF EXISTS "account standing: can post" ON public.media_attachments;
CREATE POLICY "account standing: can post" ON public.media_attachments
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (public.account_can_post(auth.uid()));

DROP POLICY IF EXISTS "account standing: can post" ON public.listing_posts;
CREATE POLICY "account standing: can post" ON public.listing_posts
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (public.account_can_post(auth.uid()));

DROP POLICY IF EXISTS "account standing: can post" ON public.claims;
CREATE POLICY "account standing: can post" ON public.claims
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (public.account_can_post(auth.uid()));


-- ─── 3. Held out of Discover ─────────────────────────────────────────────────

ALTER TABLE public.listings
  ADD COLUMN IF NOT EXISTS discover_hold boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.listings.discover_hold IS
  'Ticket 303: true while the owner is restricted. Left out of search, Discover and the map; the page itself stays live.';

-- People can't change discover_hold themselves, and a restricted account can't
-- send a page to review or publish it (that would be posting something new).
-- System writers (service_role, definer functions) pass, as in
-- a0_listings_owner_guard. Runs after a0 and a1 (name order).
CREATE OR REPLACE FUNCTION public.listings_standing_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.discover_hold THEN
      RAISE EXCEPTION USING ERRCODE = '42501',
        MESSAGE = 'This field can only be changed by The BLACQList.';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.discover_hold IS DISTINCT FROM OLD.discover_hold THEN
    RAISE EXCEPTION USING ERRCODE = '42501',
      MESSAGE = 'This field can only be changed by The BLACQList.';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status
     AND NEW.status IN ('pending', 'published')
     AND NOT public.account_can_post(auth.uid()) THEN
    RAISE EXCEPTION USING ERRCODE = '42501',
      MESSAGE = 'Your account can''t post right now. See your email for details.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS a2_listings_standing_guard ON public.listings;
CREATE TRIGGER a2_listings_standing_guard
  BEFORE INSERT OR UPDATE ON public.listings
  FOR EACH ROW
  EXECUTE FUNCTION public.listings_standing_guard();


-- ─── 4. A banned person's messages ───────────────────────────────────────────

ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS hidden_at timestamptz;

COMMENT ON COLUMN public.messages.hidden_at IS
  'Ticket 303: set when the sender is banned. Hidden from both participants; kept for admins as evidence.';

DROP POLICY IF EXISTS "messages: participant select" ON public.messages;
CREATE POLICY "messages: participant select" ON public.messages
  FOR SELECT TO authenticated
  USING (
    hidden_at IS NULL
    AND EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = messages.conversation_id
        AND (c.customer_user_id = auth.uid() OR owns_listing(c.listing_id))
    )
  );


-- ─── 5. 'conduct' as a page-hide reason ──────────────────────────────────────

ALTER TABLE public.page_do_not_re_add DROP CONSTRAINT IF EXISTS page_do_not_re_add_reason_check;
ALTER TABLE public.page_do_not_re_add ADD CONSTRAINT page_do_not_re_add_reason_check
  CHECK (reason IN ('owner_asked', 'closed', 'not_eligible', 'duplicate', 'conduct', 'other'));

-- Same body as 20261207000000, with 'conduct' in the reason list.
CREATE OR REPLACE FUNCTION public.admin_hide_page(
  p_listing_id uuid,
  p_admin_id   uuid,
  p_reason     text,
  p_note       text,
  p_mark       boolean
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_listing listings%ROWTYPE;
  v_note    text := nullif(btrim(coalesce(p_note, '')), '');
  v_mark    boolean := coalesce(p_mark, false);
  v_city_slug text;
  v_city_name text;
BEGIN
  IF p_admin_id IS NULL THEN
    RAISE EXCEPTION 'An admin is required.';
  END IF;
  IF p_reason IS NULL
     OR p_reason NOT IN ('owner_asked', 'closed', 'not_eligible', 'duplicate', 'conduct', 'other') THEN
    RAISE EXCEPTION 'Unknown reason.';
  END IF;
  IF p_reason = 'other' AND v_note IS NULL THEN
    RAISE EXCEPTION 'A note is required for this reason.';
  END IF;

  SELECT * INTO v_listing FROM listings WHERE id = p_listing_id FOR UPDATE;
  IF NOT FOUND OR v_listing.deleted_at IS NOT NULL THEN RETURN 'not_found'; END IF;
  IF v_listing.entity_type = 'job' THEN RETURN 'is_job'; END IF;
  IF v_listing.status <> 'published' THEN RETURN 'not_published'; END IF;

  UPDATE listings
  SET status = 'unpublished', last_admin_updated_at = now()
  WHERE id = p_listing_id;

  IF v_mark THEN
    SELECT c.slug, c.name INTO v_city_slug, v_city_name
    FROM cities c WHERE c.id = v_listing.city_id;

    INSERT INTO page_do_not_re_add (page_id, slug, name, city_slug, city_name, reason)
    VALUES (p_listing_id, v_listing.slug, v_listing.name, v_city_slug, v_city_name, p_reason)
    ON CONFLICT (page_id) DO UPDATE
      SET slug = EXCLUDED.slug, name = EXCLUDED.name,
          city_slug = EXCLUDED.city_slug, city_name = EXCLUDED.city_name,
          reason = EXCLUDED.reason, marked_at = now();
  END IF;

  -- clock_timestamp: two actions in one transaction must still sort.
  INSERT INTO admin_audit_log
    (admin_user_id, action, target_table, target_id, before_state, after_state, created_at)
  VALUES
    (p_admin_id, 'unpublish_page', 'listings', p_listing_id,
     jsonb_build_object('status', 'published'),
     jsonb_strip_nulls(jsonb_build_object(
       'status', 'unpublished', 'reason', p_reason, 'note', v_note,
       'do_not_re_add', v_mark, 'name', v_listing.name, 'slug', v_listing.slug)),
     clock_timestamp());

  RETURN 'ok';
END;
$$;


-- ─── 6. Report queue types ───────────────────────────────────────────────────

ALTER TABLE public.moderation_queue DROP CONSTRAINT IF EXISTS moderation_queue_queue_type_check;
ALTER TABLE public.moderation_queue ADD CONSTRAINT moderation_queue_queue_type_check
  CHECK (queue_type IN (
    'claim',
    'correction',
    'review',
    'flagged_listing',
    'verification',
    'new_submission',
    'message_report',
    'photo_report',
    'review_report'
  ));


-- ─── 7. Restrict ─────────────────────────────────────────────────────────────
-- Returns 'ok', 'already_restricted' or 'already_banned'. Bad input raises and
-- nothing is written.

CREATE OR REPLACE FUNCTION public.admin_restrict_account(
  p_user_id       uuid,
  p_admin_id      uuid,
  p_reason_code   text,
  p_note          text,
  p_queue_item_id uuid
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_note    text := nullif(btrim(coalesce(p_note, '')), '');
  v_current account_standing%ROWTYPE;
  v_held    uuid[];
  v_now     timestamptz := now();
BEGIN
  IF p_admin_id IS NULL THEN RAISE EXCEPTION 'An admin is required.'; END IF;
  IF p_user_id IS NULL THEN RAISE EXCEPTION 'An account is required.'; END IF;
  IF p_user_id = p_admin_id THEN RAISE EXCEPTION 'You can''t change your own standing.'; END IF;
  IF p_reason_code IS NULL
     OR p_reason_code NOT IN ('hate_or_discrimination', 'against_mission', 'other') THEN
    RAISE EXCEPTION 'Unknown reason.';
  END IF;
  IF v_note IS NULL THEN RAISE EXCEPTION 'A note is required.'; END IF;

  SELECT * INTO v_current FROM account_standing WHERE user_id = p_user_id FOR UPDATE;
  IF FOUND AND v_current.lifted_at IS NULL THEN
    RETURN CASE v_current.status WHEN 'banned' THEN 'already_banned' ELSE 'already_restricted' END;
  END IF;

  INSERT INTO account_standing
    (user_id, status, reason_code, note, set_by, set_at, appeal_until,
     appeal_received_at, lifted_at, lifted_by, queue_item_id)
  VALUES
    (p_user_id, 'restricted', p_reason_code, v_note, p_admin_id, v_now, v_now + interval '14 days',
     NULL, NULL, NULL, p_queue_item_id)
  ON CONFLICT (user_id) DO UPDATE
    SET status = EXCLUDED.status, reason_code = EXCLUDED.reason_code, note = EXCLUDED.note,
        set_by = EXCLUDED.set_by, set_at = EXCLUDED.set_at, appeal_until = EXCLUDED.appeal_until,
        appeal_received_at = NULL, lifted_at = NULL, lifted_by = NULL,
        queue_item_id = EXCLUDED.queue_item_id;

  WITH held AS (
    UPDATE listings SET discover_hold = true
    WHERE owner_user_id = p_user_id AND deleted_at IS NULL AND NOT discover_hold
    RETURNING id
  )
  SELECT coalesce(array_agg(id), '{}') INTO v_held FROM held;

  IF p_queue_item_id IS NOT NULL THEN
    UPDATE moderation_queue SET status = 'resolved', resolved_at = v_now
    WHERE id = p_queue_item_id AND status IN ('pending', 'assigned');
  END IF;

  INSERT INTO admin_audit_log
    (admin_user_id, action, target_table, target_id, before_state, after_state, created_at)
  VALUES
    (p_admin_id, 'restrict_account', 'account_standing', p_user_id,
     jsonb_build_object('status', 'good'),
     jsonb_strip_nulls(jsonb_build_object(
       'status', 'restricted', 'reason_code', p_reason_code, 'note', v_note,
       'appeal_until', v_now + interval '14 days', 'pages_held', to_jsonb(v_held),
       'queue_item_id', p_queue_item_id)),
     clock_timestamp());

  RETURN 'ok';
END;
$$;


-- ─── 8. Ban ──────────────────────────────────────────────────────────────────
-- Returns 'ok' or 'already_banned'. A restricted account can be banned. Hides,
-- never deletes: the rows stay as evidence. Sign-in is blocked by the server
-- action (auth ban_duration), then admin_end_sessions() signs them out.

CREATE OR REPLACE FUNCTION public.admin_ban_account(
  p_user_id       uuid,
  p_admin_id      uuid,
  p_reason_code   text,
  p_note          text,
  p_queue_item_id uuid
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_note     text := nullif(btrim(coalesce(p_note, '')), '');
  v_current  account_standing%ROWTYPE;
  v_before   text := 'good';
  v_now      timestamptz := now();
  v_page     record;
  v_hidden   uuid[] := '{}';
  v_marked   uuid[] := '{}';
  v_jobs     uuid[];
  v_reviews  uuid[];
  v_replies  jsonb;
  v_messages integer;
  v_city_slug text;
  v_city_name text;
BEGIN
  IF p_admin_id IS NULL THEN RAISE EXCEPTION 'An admin is required.'; END IF;
  IF p_user_id IS NULL THEN RAISE EXCEPTION 'An account is required.'; END IF;
  IF p_user_id = p_admin_id THEN RAISE EXCEPTION 'You can''t change your own standing.'; END IF;
  IF p_reason_code IS NULL
     OR p_reason_code NOT IN ('hate_or_discrimination', 'against_mission', 'other') THEN
    RAISE EXCEPTION 'Unknown reason.';
  END IF;
  IF v_note IS NULL THEN RAISE EXCEPTION 'A note is required.'; END IF;

  SELECT * INTO v_current FROM account_standing WHERE user_id = p_user_id FOR UPDATE;
  IF FOUND AND v_current.lifted_at IS NULL THEN
    IF v_current.status = 'banned' THEN RETURN 'already_banned'; END IF;
    v_before := v_current.status;
  END IF;

  INSERT INTO account_standing
    (user_id, status, reason_code, note, set_by, set_at, appeal_until,
     appeal_received_at, lifted_at, lifted_by, queue_item_id)
  VALUES
    (p_user_id, 'banned', p_reason_code, v_note, p_admin_id, v_now, v_now + interval '14 days',
     NULL, NULL, NULL, p_queue_item_id)
  ON CONFLICT (user_id) DO UPDATE
    SET status = EXCLUDED.status, reason_code = EXCLUDED.reason_code, note = EXCLUDED.note,
        set_by = EXCLUDED.set_by, set_at = EXCLUDED.set_at, appeal_until = EXCLUDED.appeal_until,
        appeal_received_at = NULL, lifted_at = NULL, lifted_by = NULL,
        queue_item_id = EXCLUDED.queue_item_id;

  -- Pages (not jobs). Live ones come down through admin_hide_page, which writes
  -- its own audit row and the mark. The rest get the mark only, so a draft or
  -- a page in review can't be approved back later without someone noticing.
  FOR v_page IN
    SELECT id, status, slug, name, city_id FROM listings
    WHERE owner_user_id = p_user_id AND deleted_at IS NULL AND entity_type <> 'job'
    ORDER BY created_at
  LOOP
    IF v_page.status = 'published' THEN
      PERFORM admin_hide_page(v_page.id, p_admin_id, 'conduct', 'Account banned', true);
      v_hidden := v_hidden || v_page.id;
    ELSE
      SELECT c.slug, c.name INTO v_city_slug, v_city_name FROM cities c WHERE c.id = v_page.city_id;
      INSERT INTO page_do_not_re_add (page_id, slug, name, city_slug, city_name, reason)
      VALUES (v_page.id, v_page.slug, v_page.name, v_city_slug, v_city_name, 'conduct')
      ON CONFLICT (page_id) DO UPDATE SET reason = 'conduct', marked_at = now();
      IF v_page.status = 'pending' THEN
        UPDATE listings SET status = 'draft', last_admin_updated_at = v_now WHERE id = v_page.id;
      END IF;
    END IF;
    v_marked := v_marked || v_page.id;
  END LOOP;

  -- Jobs: admin_hide_page refuses them (ticket 284), so they come down here.
  WITH jobs AS (
    UPDATE listings SET status = 'unpublished', last_admin_updated_at = v_now
    WHERE owner_user_id = p_user_id AND deleted_at IS NULL
      AND entity_type = 'job' AND status IN ('published', 'pending')
    RETURNING id
  )
  SELECT coalesce(array_agg(id), '{}') INTO v_jobs FROM jobs;

  -- Out of Discover too, in case an admin puts a page back before a Lift.
  UPDATE listings SET discover_hold = true
  WHERE owner_user_id = p_user_id AND deleted_at IS NULL AND NOT discover_hold;

  -- Their reviews: removed, not deleted. The stats trigger recounts the pages.
  WITH removed AS (
    UPDATE reviews SET status = 'removed', reviewed_at = v_now, reviewed_by = p_admin_id
    WHERE reviewer_user_id = p_user_id AND status IN ('intake', 'pending_approval', 'published')
    RETURNING id
  )
  SELECT coalesce(array_agg(id), '{}') INTO v_reviews FROM removed;

  -- Their replies to reviews on their pages. The text goes into the audit row
  -- (evidence) and comes off the review.
  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'review_id', r.id, 'owner_response', r.owner_response,
           'owner_responded_at', r.owner_responded_at)), '[]'::jsonb)
  INTO v_replies
  FROM reviews r JOIN listings l ON l.id = r.listing_id
  WHERE l.owner_user_id = p_user_id AND r.owner_response IS NOT NULL;

  UPDATE reviews r SET owner_response = NULL, owner_responded_at = NULL
  FROM listings l
  WHERE l.id = r.listing_id AND l.owner_user_id = p_user_id AND r.owner_response IS NOT NULL;

  -- Their messages: hidden from both sides, kept for admins.
  UPDATE messages SET hidden_at = v_now
  WHERE sender_user_id = p_user_id AND hidden_at IS NULL;
  GET DIAGNOSTICS v_messages = ROW_COUNT;

  UPDATE conversations c SET last_message_preview = NULL
  WHERE c.last_message_preview IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM messages m
      WHERE m.conversation_id = c.id AND m.sender_user_id = p_user_id
    );

  INSERT INTO messaging_suspensions (user_id, suspended_by, queue_item_id)
  VALUES (p_user_id, p_admin_id, p_queue_item_id)
  ON CONFLICT (user_id) DO NOTHING;

  IF p_queue_item_id IS NOT NULL THEN
    UPDATE moderation_queue SET status = 'resolved', resolved_at = v_now
    WHERE id = p_queue_item_id AND status IN ('pending', 'assigned');
  END IF;

  INSERT INTO admin_audit_log
    (admin_user_id, action, target_table, target_id, before_state, after_state, created_at)
  VALUES
    (p_admin_id, 'ban_account', 'account_standing', p_user_id,
     jsonb_build_object('status', v_before, 'owner_replies', v_replies),
     jsonb_strip_nulls(jsonb_build_object(
       'status', 'banned', 'reason_code', p_reason_code, 'note', v_note,
       'appeal_until', v_now + interval '14 days',
       'pages_hidden', to_jsonb(v_hidden), 'pages_marked', to_jsonb(v_marked),
       'jobs_unpublished', to_jsonb(v_jobs), 'reviews_removed', to_jsonb(v_reviews),
       'replies_removed', jsonb_array_length(v_replies), 'messages_hidden', v_messages,
       'queue_item_id', p_queue_item_id)),
     clock_timestamp());

  RETURN 'ok';
END;
$$;


-- ─── 9. Lift ─────────────────────────────────────────────────────────────────
-- Returns 'ok' or 'not_found' (nothing in force). A restriction comes off
-- fully. For a ban this ends the standing only: the server action lifts the
-- sign-in block, and hidden pages come back one at a time through Put Back.
-- Removed reviews, removed replies, hidden messages and the messaging
-- suspension stay as they are.

CREATE OR REPLACE FUNCTION public.admin_lift_standing(
  p_user_id  uuid,
  p_admin_id uuid,
  p_note     text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_note    text := nullif(btrim(coalesce(p_note, '')), '');
  v_current account_standing%ROWTYPE;
  v_freed   uuid[];
BEGIN
  IF p_admin_id IS NULL THEN RAISE EXCEPTION 'An admin is required.'; END IF;
  IF v_note IS NULL THEN RAISE EXCEPTION 'A note is required.'; END IF;

  SELECT * INTO v_current FROM account_standing WHERE user_id = p_user_id FOR UPDATE;
  IF NOT FOUND OR v_current.lifted_at IS NOT NULL THEN RETURN 'not_found'; END IF;

  UPDATE account_standing SET lifted_at = now(), lifted_by = p_admin_id
  WHERE user_id = p_user_id;

  WITH freed AS (
    UPDATE listings SET discover_hold = false
    WHERE owner_user_id = p_user_id AND discover_hold
    RETURNING id
  )
  SELECT coalesce(array_agg(id), '{}') INTO v_freed FROM freed;

  INSERT INTO admin_audit_log
    (admin_user_id, action, target_table, target_id, before_state, after_state, created_at)
  VALUES
    (p_admin_id, 'lift_standing', 'account_standing', p_user_id,
     jsonb_build_object('status', v_current.status, 'reason_code', v_current.reason_code,
                        'set_at', v_current.set_at),
     jsonb_build_object('status', 'good', 'note', v_note, 'pages_released', to_jsonb(v_freed)),
     clock_timestamp());

  RETURN 'ok';
END;
$$;


-- ─── 10. Appeal received ─────────────────────────────────────────────────────
-- One appeal. Returns 'ok', 'not_found', 'already_received' or 'too_late'.

CREATE OR REPLACE FUNCTION public.admin_standing_appeal_received(
  p_user_id  uuid,
  p_admin_id uuid
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_current account_standing%ROWTYPE;
BEGIN
  IF p_admin_id IS NULL THEN RAISE EXCEPTION 'An admin is required.'; END IF;

  SELECT * INTO v_current FROM account_standing WHERE user_id = p_user_id FOR UPDATE;
  IF NOT FOUND OR v_current.lifted_at IS NOT NULL THEN RETURN 'not_found'; END IF;
  IF v_current.appeal_received_at IS NOT NULL THEN RETURN 'already_received'; END IF;
  IF now() > v_current.appeal_until THEN RETURN 'too_late'; END IF;

  UPDATE account_standing SET appeal_received_at = now() WHERE user_id = p_user_id;

  INSERT INTO admin_audit_log
    (admin_user_id, action, target_table, target_id, before_state, after_state, created_at)
  VALUES
    (p_admin_id, 'standing_appeal_received', 'account_standing', p_user_id,
     jsonb_build_object('status', v_current.status, 'appeal_until', v_current.appeal_until),
     jsonb_build_object('appeal_received', true),
     clock_timestamp());

  RETURN 'ok';
END;
$$;


-- ─── 11. Sign a banned account out everywhere ────────────────────────────────
-- Called after the auth ban is set. Deleting the sessions ends every refresh
-- token, so the next request finds no session.

CREATE OR REPLACE FUNCTION public.admin_end_sessions(p_user_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ended integer;
BEGIN
  DELETE FROM auth.sessions WHERE user_id = p_user_id;
  GET DIAGNOSTICS v_ended = ROW_COUNT;
  RETURN v_ended;
END;
$$;


-- ─── 12. Who may call what ───────────────────────────────────────────────────

REVOKE ALL ON FUNCTION public.account_can_post(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.account_can_post(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.admin_restrict_account(uuid, uuid, text, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_ban_account(uuid, uuid, text, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_lift_standing(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_standing_appeal_received(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_end_sessions(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_restrict_account(uuid, uuid, text, text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_ban_account(uuid, uuid, text, text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_lift_standing(uuid, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_standing_appeal_received(uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_end_sessions(uuid) TO service_role;

NOTIFY pgrst, 'reload schema';
