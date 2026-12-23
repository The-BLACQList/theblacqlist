# Ticket 453: Photos, Video and Ticket Sales on Events

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #702 (`7d4350a5`) 2026-12-22
**Depends on:** 449 (Add an Event in the New Look), 300 (Real Photos Rule), 119 (photo limits).
**Branch:** main, stacked on 449.
**Gates:** GATE-DATA. `20270117000000_event_tickets.sql` must run on production **before** the merge: event pages read the new columns by name. It is on staging. No new flag. Live on merge.
**Decision record:** founder, 2026-12-22: "should be able to add images and video to events as well as booking/ticket sales info".

## Why

An event's owner could type a ticket link and nothing else about the sale. Photos sat on a separate page the editor never mentioned, and video had no place at all.

## What Was Done

- **Add an Event:** a Tickets & Booking group: link, button words, price. The page says photos and video come next.
- **Editor:** new Tickets & Booking, Photos and Video sections.
- **Buttons:** Get Tickets, RSVP, Register, Book Now or Learn More.
- **Sold Out:** one tick swaps the button for a Sold Out label and tells search engines.
- **Ticket notes:** up to 300 characters, for doors, age limits or refunds.
- **Photos:** the same banner, crop and gallery a business page uses. The owner says whether each image is a real photo or a flyer. Flyers are filed under Flyers & Ads.
- **Video:** an uploaded file or a YouTube or Vimeo link. The public page gets a Video tab.
- **Limits follow the owner's plan.** An event has no plan of its own, so it was held to Free's limits.
- **Event times:** the editor shows the time that was typed. Saving it no longer moves it.
- The name and SEO boxes say event or page, not business. The alt-text pencil is 44px, on business pages too.

## Not Included

- Selling tickets on The BLACQList. The sale happens on the site the owner links to.
- Event times by time zone. Add to Calendar, Plan Your Day and the "event is over" check read a typed time as the server's time. Needs its own ticket.

## Done When

- An owner can add an event, sell or book through a link, add photos, a flyer and video, and mark it Sold Out.
- No sideways scroll and no text under 12px at 320, 390, 1024 and 1440.
- The migration test passes on a real Postgres. CI has none, so it is run by hand.
- The founder has checked it on a Preview.
