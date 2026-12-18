-- =============================================================================
-- Import auto-fill: a suggested slot on imported product photos.
-- =============================================================================
-- Founder, 2026-12-18: the Shopify import should try to place photos (Main,
-- Real, Styled). Main and Real still need the owner's own tick (ticket 355),
-- so the import never sets them. It stores every photo of a physical product
-- as Styled and marks the ones that look like the real item here. The editor
-- shows those as one "tick and move" card; saving the photos clears the mark.
--
--   * Nullable, no default: a photo without a suggestion is just Styled.
--   * Only 'main' or 'real'. The kind column and its checks are unchanged,
--     so marketplace_product_media_ready still decides what can go live.
--
-- GATE-DATA: staging with the import auto-fill PR; production at the Shop
-- go-live. Idempotent: safe to run twice.
--
-- DOWN:
--   ALTER TABLE product_images DROP CONSTRAINT IF EXISTS product_images_suggested_slot_check;
--   ALTER TABLE product_images DROP COLUMN IF EXISTS suggested_slot;
-- =============================================================================

ALTER TABLE product_images ADD COLUMN IF NOT EXISTS suggested_slot text NULL;

ALTER TABLE product_images DROP CONSTRAINT IF EXISTS product_images_suggested_slot_check;
ALTER TABLE product_images
  ADD CONSTRAINT product_images_suggested_slot_check CHECK (suggested_slot IN ('main', 'real'));

COMMENT ON COLUMN product_images.suggested_slot IS
  'Import auto-fill: where the import thinks this Styled photo belongs. Never a tick; the owner moves it in the editor.';
