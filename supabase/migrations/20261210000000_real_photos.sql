-- =============================================================================
-- Real Photos Rule (ticket 300, 2026-12-01).
--
-- Founder rule: AI images are fine for flyers and ads; photos that show what a
-- customer is buying must be real. Gallery uploads now carry a provenance check
-- (lib/media/provenance.ts). When it finds an AI marker and the owner says the
-- image is a flyer or ad, the photo is filed under the "Flyers & Ads" album and
-- tagged here so the public gallery can label it "AI-Made".
--
-- 1. media_attachments.ai_made: true only when the check found an AI marker
--    and the owner kept the image as a flyer or ad. Default false; existing
--    rows stay false (unknown, never claimed real).
--
-- 2. moderation_queue.queue_type gains:
--      'photo_report'  - a visitor's Report This Photo (ticket 300)
--      'review_report' - a report on a published review or reply (ticket 303)
--    Both are listed here so whichever of 300 / 303 runs second keeps the
--    other's value. Ticket 303's migration must keep 'photo_report' in its list.
--
-- No policy change. moderation_queue stays service-role only; the report goes
-- through a server action. ai_made is written by the upload route and the site
-- import with the service client, like the rest of the row.
--
-- Down:
--   ALTER TABLE public.media_attachments DROP COLUMN IF EXISTS ai_made;
--   DELETE FROM public.moderation_queue WHERE queue_type IN ('photo_report', 'review_report');
--   ALTER TABLE public.moderation_queue DROP CONSTRAINT IF EXISTS moderation_queue_queue_type_check;
--   ALTER TABLE public.moderation_queue ADD CONSTRAINT moderation_queue_queue_type_check
--     CHECK (queue_type IN ('claim','correction','review','flagged_listing','verification','new_submission','message_report'));
-- =============================================================================

ALTER TABLE public.media_attachments
  ADD COLUMN IF NOT EXISTS ai_made boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.media_attachments.ai_made IS
  'Ticket 300: the upload check found an AI marker and the owner kept it as a flyer or ad. Shown as "AI-Made" on the public gallery.';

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
