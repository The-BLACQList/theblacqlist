# Ticket 451: Fold the New Look In and Remove the Switch

**Phase:** V1.5 · **Priority:** P2 · **Status:** Merged #707 (`f9f5e8a5`) 2026-12-22
**Depends on:** 450 (old pages and flag removed).
**Branch:** main.
**Gates:** none. No migration. Live on merge.
**Decision record:** founder, 2026-12-22: "pass, remove the old look code".

## Why

After 450 there is one signed-in look, but its classes still sat on top of the old ones as `look-new:` overrides, switched on by `data-look="new"`. Every edit had to be made against two sets of classes.

## What Was Done

- About 1,570 `look-new:` classes in 129 files are folded in. The new class replaces the old one it overrode. A script worked out which old classes no longer had any effect; the rest were read and done by hand.
- `@custom-variant look-new`, `LOOK_NEW` and `data-look="new"` are gone.
- The rule that caps `b` and `strong` at 600 now hangs on `data-signed-in`, on the same roots: `SignedInFrame`, the admin layout, Finish Your Page and Add an Event.
- Old wording kept beside the new (`Words`, `RequiredStar`, the `plain` props) is gone.
- `NEW_*` class constants in `components/admin/refresh` are now `KIT_*`.
- `FilterTabs` leaves out a status with nothing in it, instead of drawing it hidden.

`data-look` on business page heroes and in `app/example/[variant]` is a different feature and stays.

## Small Differences, on Purpose

- Three pop-ups open outside the old switch, so they still wore the old look. They now match: the banner crop, the site import sheet and the unsaved-changes question on Profile.
- The "invite them" line on the Add a Receipt form was still small and orange. It now matches the one on Receipts.
- Admin: the empty Search Analytics line is left-aligned, and the empty BLACQLight, Collections and Guides lists have 16px less space above.
- Admin: 20px of leftover blank space under the Add a Business form on collection edit is gone.
- Admin: a few gold or dark hover colours left from the old look are gone.

## Done When

- No `look-new`, `LOOK_NEW` or `newLook` in `app`, `components` or `lib`.
- The same pages, with the same staging data, match before and after at 390, 1024 and 1440, apart from the list above.
- CI is green and the founder says OK.
