# Ticket 214: My stores, a one-time sheet and a header chip

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #531 `f8806abe` into `staging/shop`, 2026-12-11
**Depends on:** 213
**Gates:** a migration (GATE-DATA) for signed-in picks. A Privacy agent pass, and a line in the privacy policy, before it ships: picked stores say roughly where someone lives. Behind `FEATURE_MARKETPLACE_OPEN`.
**Decision record:** S4 B (founder, 2026-11-08), a one-time sheet then a header chip. Q9 C, no cap on stores. Q5 A, sign-in only to save a list, so store picks work signed out.

## Why

The shopper's own stores come first on every product page and in every list result. We ask once, at the moment it matters, then stay out of the way.

## Scope

In:
- **The sheet,** as drawn on S4-B:
  - "Pick your stores";
  - the body: "Choose the stores you already shop at. We'll check them first for Black-owned brands.";
  - a ZIP field with `inputMode="numeric"`;
  - "Stores near {zip}": active physical stores from 213 within 25 miles, nearest first, each with its distance;
  - checkboxes, then **Save my stores** with the count, and "Not now".
  It opens before the first list results, and from the header chip. If the shopper taps "Not now", it isn't asked again on that device.
- **The header chip** on Shop pages:
  - "Pick your stores" when none are picked;
  - "{n} stores" or the store name once picked.
  Tapping it reopens the sheet.
- **Storage:**
  - signed out, the picks stay on the device, in localStorage with try/catch;
  - signed in, a migration adds `shopper_stores` (`profile_id`, `store_id`, `created_at`, both together as the primary key, CASCADE on profile delete), with RLS so a shopper can only see their own picks;
  - on sign-in, device picks are merged into the account.
- **Account.** A "My stores" section on `/account`, where the shopper can remove stores or open the sheet.
- **Account deletion.** Delete the shopper's rows. The CASCADE covers this. Check it against the deletion-trigger gotcha: the delete must not need a trigger.

Out:
- A cap. There is none (Q9 C).
- Store suggestions based on location access. The ZIP is enough for v1.

## Built (2026-12-11)

- **Migration** `20270101000000_my_stores.sql`, staging only. The down block is in the file's header.
  - `us_zips`: one centre point per 5-digit ZIP from the Census 2024 ZCTA Gazetteer (public domain), 33,791 rows in `data/geo/us-zips.csv`. Built by `scripts/geo/build-us-zips.ts`, loaded by `pnpm seed:us-zips` (refuses remote without `--yes` and production without `--production`). The ZIP lookup never leaves our database, like `us_places` (230).
  - `stores_near_zip(zip, miles, limit)`: SECURITY INVOKER, miles held to 1 to 50, limit to 1 to 100, bounding box then haversine, nearest first, distance to 0.1 mi. Returns `{ known, stores }`.
  - **One change from the Scope:** a store shows only when it has at least one approved stockist the caller can see. A store whose rows are all pending or declined is a brand's unreviewed entry, so it stays out of the sheet.
  - `shopper_stores`: primary key (profile, store), CASCADE on profile and on store, no trigger. RLS: own rows read, insert (active physical stores) and delete; no update.
- **Routes**, all 404 while `FEATURE_MARKETPLACE_OPEN` is off, rate limited per user or IP:
  - `POST /api/marketplace/stores/near { zip }`. A POST so the ZIP stays out of URLs and logs. Nothing writes or logs it.
  - `POST /api/marketplace/stores/lookup { ids }`: names for signed-out picks.
  - `GET` and `PUT /api/marketplace/my-stores`, `POST /api/marketplace/my-stores/merge`. PUT and merge are 401 signed out.
- **Browser** `lib/marketplace/myStores/client.ts`: one store per page. Signed out, store ids in localStorage (`blacqlist.myStores.v1`), every access in try/catch. At sign-in the device picks merge into the account once and the device copy is cleared. A store that closes drops off.
- **Sheet** `components/marketplace/myStores/MyStoresSheet.tsx`, Radix Dialog (focus trap, Escape, focus back to the chip). Bottom sheet on phones, centred from `sm`. "Pick Your Stores", "ZIP Code", "Find Stores", "Stores Near {zip}", "Your Stores" (picks outside this ZIP), "Save My Stores (n)", "Not Now". Escape, the X or a tap outside count as Not Now, so a dismissed sheet doesn't come back on every page.
- **Chip** at the top of every `/marketplace` page (`app/(public)/marketplace/layout.tsx`): "Pick Your Stores", the store name, or "{n} Stores". The sheet asks by itself on `/marketplace/products`, before the results (`MyStoresPrompt`); 218 places it before its list results.
- **Account:** "My Stores" on `/account` with Remove and "Pick Your Stores" or "Change My Stores", behind the Shop flag.
- **Privacy policy:** a My Stores line, shown while the Shop is open: store ids kept with the account or on the device, the ZIP list is our own, the ZIP isn't saved. `[Needs Privacy agent review]` before the Shop goes live.
- **Tests:** `tests/migrations/my-stores.test.ts` (5, real Postgres: distance order, ZIP+4, unknown ZIP, RLS, 20 picks, cascade with no trigger, down) and `tests/my-stores-214.test.ts` (29).
- **Go-live:** `us_zips` needs its rows on production with the migration (`pnpm seed:us-zips --yes --production`), at the Shop go-live with the founder's OK.

## Checks

- No ZIP is ever stored, signed in or out. Only store ids are kept.
- Signed out: pick two stores, reload, and both are still picked. Sign in, and both show on `/account`.
- Twenty picks save fine.
- Deleting the account removes the shopper's `shopper_stores` rows, and the deletion E2E still passes.
- The sheet traps focus, Escape closes it, and focus goes back to the chip. Tap targets are at least 44px at 375px.
