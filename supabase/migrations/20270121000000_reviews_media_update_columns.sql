-- =============================================================================
-- Migration: limit what members can change on reviews and photos (ticket 488)
-- Product: The BLACQList
--
-- Row rules say WHICH rows a member may update. They do not say which columns.
-- Two rules were wider than the app:
--
--   * reviews, "owner_can_respond_to_reviews" (20260517000001): meant for the
--     owner's reply only, but a signed-in page owner could also change the
--     stars, words, dates and author of published reviews on their page.
--   * media_attachments, "uploader update own" (20260510000001): an uploader
--     could approve their own review photo, or move a photo to another page.
--
-- Column grants close both. The row rules stay as they are. What members
-- change from their own sign-in is all that is granted back:
--   reviews            owner_response, owner_responded_at
--                      (lib/actions/reviews/submitReviewResponse.ts)
--   media_attachments  alt_text
--                      (lib/actions/dashboard/updateMediaAltText.ts)
-- Every other write goes through the service role, which is not touched.
--
-- No app change is needed, so this can run before or after a deploy.
-- No data is read, written or deleted. Safe to run twice.
-- =============================================================================

BEGIN;

REVOKE UPDATE ON public.reviews FROM anon, authenticated;
GRANT UPDATE (owner_response, owner_responded_at) ON public.reviews TO authenticated;

REVOKE UPDATE ON public.media_attachments FROM anon, authenticated;
GRANT UPDATE (alt_text) ON public.media_attachments TO authenticated;

COMMIT;

-- =============================================================================
-- DOWN PLAN (run by hand; this reopens both gaps)
-- =============================================================================
-- GRANT UPDATE ON public.reviews TO anon, authenticated;
-- GRANT UPDATE ON public.media_attachments TO anon, authenticated;
-- =============================================================================
