-- =============================================================================
-- Ticket 414 round 4 (founder 12-20): a map point for each event venue.
--
-- Plan Your Day measures the trip into an event from the stop before it. An
-- event had only its venue address, so every event leg said "Travel Time
-- Unknown". The founder's pick: map the venue when the event is saved, plus
-- a one-time fill for events already listed (scripts/geocode-events.ts).
--
--   lat, lng   the venue's map point, same type as listing_details_business.
--              Null when the event is online, has no venue address, or the
--              address didn't geocode (no pin; never a failed save).
--
-- No new policy or grant: the table's existing row policies and table-level
-- grants cover the new columns. Additive and nullable, so the app before this
-- change keeps working.
-- =============================================================================

alter table public.listing_details_event
  add column if not exists lat numeric,
  add column if not exists lng numeric;

comment on column public.listing_details_event.lat is 'Venue map point (ticket 414). Null: online, no address, or no geocode match.';
comment on column public.listing_details_event.lng is 'Venue map point (ticket 414). Null: online, no address, or no geocode match.';
