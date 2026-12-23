-- =============================================================================
-- Ticket 453 (founder 12-22): booking and ticket details on events.
--
-- An event had a link and a price. Owners also need to say what the button
-- does, that tickets are gone, and the small print a buyer looks for.
--
--   tickets_sold_out   true swaps the ticket button for "Sold Out" on the
--                      public page. The link stays saved, so turning it off
--                      brings the button back.
--   ticket_notes       a short note under the button: doors, age, refunds.
--   cta_type           now also accepts 'book' (Book Now).
--
-- No new policy or grant: the table's existing row policies and table-level
-- grants cover the new columns. Additive, with a default, so the app before
-- this change keeps working. Apply BEFORE the code that reads the columns: the
-- public event page selects them by name.
-- =============================================================================

alter table public.listing_details_event
  add column if not exists tickets_sold_out boolean not null default false,
  add column if not exists ticket_notes text;

alter table public.listing_details_event
  drop constraint if exists listing_details_event_ticket_notes_check;
alter table public.listing_details_event
  add constraint listing_details_event_ticket_notes_check
  check (ticket_notes is null or char_length(ticket_notes) <= 300);

alter table public.listing_details_event
  drop constraint if exists listing_details_event_cta_type_check;
alter table public.listing_details_event
  add constraint listing_details_event_cta_type_check
  check (cta_type in ('get-tickets', 'rsvp', 'register', 'book', 'learn-more', 'visit', 'contact'));

comment on column public.listing_details_event.tickets_sold_out is 'Ticket 453. True shows Sold Out in place of the ticket button.';
comment on column public.listing_details_event.ticket_notes is 'Ticket 453. Short ticket note: doors, age, refunds. Up to 300 characters.';
