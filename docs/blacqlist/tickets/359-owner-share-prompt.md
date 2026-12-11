# Ticket 359: Owner Share Prompt, "Check Out My Business On The BLACQList"

**Status:** DONE. Merged #512 `0cd0c060` 2026-12-11 (founder OK), prod deploy Ready, health flows 5/5, owner card checked on a live page. Code only, no migration.

## Why

Founder 2026-12-11: when owners finish their page, invite them to share it on social with a post that says "check out my business on The BLACQList".

Before this ticket nothing happened when the checklist reached 6 of 6. Finish Your Page just disappeared, and owners had no share button, only View Live Page. The share sheet (183), the share card route and the captions already existed, but all in the visitor's voice ("Look what I found on").

## Founder Picks (2026-12-11, all recommended)

1. **Moment:** a card plus a button. When the page is 6 of 6 and live, a "Your Page Is Ready" card appears on Business Home with a preview, Share Your Page and Not Now. It stays until the owner shares from the dashboard or taps Not Now. Share Your Page also stays in Quick Actions and on the edit page.
2. **Card headline:** "CHECK OUT MY BUSINESS ON" / The BLACQList. The photo, name, category and city are as on the visitor card.
3. **Caption:** one filled-in caption that the owner can edit before sharing.
4. **Emails:** a Share Your Page button in the Is Live and Claim Approved emails, plus fixes to their stale lines.

## What Changes

- **Owner card:** `lib/share/listingCard.tsx` gains `voice: 'visitor' | 'owner'`, and only the headline line changes. The card route reads `?voice=owner` (any other value is the visitor card) and keeps the published-only 404. The page's OG image stays the visitor card.
- **Caption:** `ownerCaption` in `lib/share/captions.ts`: "Check out my business on The BLACQList 🖤 {name}, {category} in {city}. Come see us." It has no "verified" (288) and no "Black-owned" (332).
- **Share sheet:** new opt-in `editableCaption`, which adds a Your Caption box above Post It. Every platform uses the edited text, and existing callers are unchanged. New campaign `owner_share` and analytics source `owner_dashboard`.
- **Business Home:**
  - **The card:** `SharePageCard` sits below Finish Your Page and shows only when the checklist is done, the page is published, there's no `share_initiated` event from `owner_dashboard` for the page, and the per-page Not Now cookie `bl_share_card_closed_<id>` isn't set (httpOnly, 1 year, path `/dashboard`).
  - **Quick Actions:** gains Share Your Page as its first tile, for live pages only.
- **Edit page:** Share Your Page sits beside View Live Page, for live pages only.
- **Deep link:** `/dashboard?share=<id>` picks that page and opens the sheet on load, then removes `?share` from the address. An id that isn't the owner's, or a page that isn't live, does nothing.
- **Emails:**
  - **Is Live** (`entity-approved`): Share Your Page goes to `/dashboard?share=<id>`, sent only when the owner submitted the page (`ownerPath`). Community submitters don't get it. The stale "private preview… signed in" paragraph is removed, since the site has been public since D0 (8 Dec).
  - **Claim Approved:** Share Your Page appears only when the page is already published. The Verified line no longer promises a "badge" or "premium features".

## Checks

- **`tests/owner-share-359.test.ts`** covers:
  - the caption text and its fallbacks;
  - only `owner` picks the owner voice;
  - the owner and visitor cards differ only in the headline (og, story, feed);
  - the route's 404 is kept;
  - the OG image stays the visitor card;
  - the `owner_share` UTM;
  - every card visibility state;
  - the cookie name;
  - the dashboard wiring;
  - both emails' buttons and their conditions.
- **`tests/entity-approved-email.test.ts`:** the "private preview" check is flipped to assert the line is gone.
- **Results:** the full vitest suite passes, and `tsc` and `eslint` (changed files) are clean.
- **Preview check:** the card appears on a complete live page; the sheet shows the owner headline in Story and Post and an editable caption; Copy Link carries `utm_campaign=owner_share`; Not Now stays hidden after a reload; the Quick Actions tile and the `?share=` link work.

## Not Changed (Follow-Ups)

- **Listing `page_view` doesn't record UTM yet:** "visits from your shares" would be its own ticket.
- **The owner's own shares still count in their Shares stat:** Featured already ignores owner activity.
