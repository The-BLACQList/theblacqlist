# Ticket 390: Website Import Tracking

**Phase:** V1.5 · **Priority:** P1 · **Status:** Planned
**Depends on:** 127 (the import).
**Gates:** none; no visible change, ships on merge. No migration.
**Decision record:** founder, 2026-12-17, website import workshop (https://claude.ai/artifact/DVqTNQ144YJ6JnycEuMGTQ): "ship the fixes".

## Why

Nothing records whether an owner saw the import, skipped it or hit an error. We can't tell a weak prompt from a broken read.

## Scope

- **Events** in `lib/analytics/constants.ts`: `site_import_shown`, `site_import_started`, `site_import_succeeded`, `site_import_failed`, `site_import_skipped`.
- **Properties:** `{ surface: 'step0' | 'edit' | 'finish', reason? }`. `reason` is the existing failure code (for example `robots_blocked`, `timeout`). No URL or host is stored.
- **Step 0** (`SiteImportStep.tsx`): shown once per mount, started on Bring In My Info, succeeded or failed on the read, skipped on Skip.
- **Edit page** (`components/listings/finish/SiteImport.tsx`): shown once per mount, started on Read My Site, succeeded or failed on the read.
- **Error wrap:** a thrown error from `readMySiteAction` on the edit page shows the friendly failure message and logs `failed` with reason `error`.

## Tests

- Event names and payloads; no URL or host in any payload.
- A thrown read shows the friendly message.
