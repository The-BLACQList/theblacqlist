# Ticket 401: Services Found, Not Typed

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #632 `e6763478`
**Depends on:** 396, 397 (the site read and the AI fill pass).
**Gates:** `FEATURE_IMPORT_FULL_FILL`. No migration.
**Decision record:** founder, 2026-12-18, services workshop ("Should a business still need to add a service or offering when it can be pulled from the website?").

## Founder picks

- **Found, Not Typed.** When a page has a website and no services, the Services card reads the site itself and lists what it found, all ticked. One tap adds them. Typing one yourself is a small link.
- **No, Count Once Added.** The meter's "At least one service or offering listed" still passes only when a service is saved. While found services are waiting, its hint says so.

## Scope

- `findMyServicesAction({ listingId })` (`lib/actions/dashboard/siteImport.ts`):
  - Off unless `FEATURE_IMPORT_FULL_FILL` is on.
  - Owner only (`ownedListing`).
  - Reads the page's saved `website_url` from `listing_details_business`. The owner types nothing.
  - Reuses `readSiteFor(..., { morePages: true })` and `fillFor`, so the existing limits hold: 5 reads an hour, 10 fill passes a day, and the spend ceiling.
  - Returns only services the page doesn't already have (`newFoundServices`).
  - On a refusal it returns `off`, `no_site`, `limited` or `failed`.
- `newFoundServices` / `serviceIsNew` (`lib/import/fillRows.ts`) use the same name matching as the import's service rows. `fillRows` now uses `serviceIsNew` too.
- `FoundServices` card (`components/listings/finish/FoundServices.tsx`), in the Services card on the edit page and the new-page finish page:
  - Shown only with the flag on, zero services, and a website saved. Otherwise the card is unchanged.
  - **Loading:** "Looking for services on {host}…"
  - **Found:**
    - Heading: "We Found N Services on {host}".
    - Note: "Drafted from your site. Check them after you add them."
    - Ticked rows, each with name · price and the description.
    - Button: "Add These N Services".
    - Link: "Add One Yourself" opens the usual form.
  - **Adding:** `addServiceAction` runs once per ticked service, in site order. The services then show in the usual list, where each can be edited or deleted, and the card goes away.
  - **Nothing found:** the usual form.
  - **Limited or failed:** the usual form plus "Try Again".
  - The read is kept in the browser for 7 days per page and site (localStorage, wrapped in try/catch), so reopening the editor doesn't read the site again.
- Events: the existing `site_import_*` events with a new surface, `services`. Counts only, never a URL.

## Deviation from the plan

- The meter hint is set in `PageFinishView` (a `meterChecklist` copy with the `service` item's hint swapped while found services wait). It isn't a new `StrengthMeter` prop.
- `lib/ai/checklist.ts` is unchanged.

## Tests

`tests/services-found-401.test.ts`:

- **`newFoundServices`:** case and spacing, site order, empty input.
- **Source guards:**
  - The flag check and the saved-website read in the action.
  - The card shows only with zero services and a website.
  - One `addServiceAction` per ticked service.
  - localStorage access inside try/catch.
  - The meter hint is used, and the checklist still passes only on a saved service.

## Preview walk

On staging page "Test — Fill Card Walk" (website set, services removed), at 390px and 1280px:

1. The Services card lists what was found.
2. "Add These N Services" puts them in the list and on the public page.
3. The meter's Services item passes.
4. A reload doesn't read the site again.
