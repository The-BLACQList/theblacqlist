# Ticket 304: Admin Lockout With Two Role Rows

**Status:** Merged #448 (`041e6d6`) 2026-12-01, founder "merge #448". Prod deploy success, `/api/health` and `/api/health/flows` 200. Code only, no migration.

## Why

An admin who held two admin-type role rows was sent home from `/admin`, and every admin action refused them. Two rows happen in two ways:

- the same `admin` row twice, or
- `admin` plus `super_admin`.

`getAdminRole` in `lib/admin/guard.ts` read the role with `.maybeSingle()`. That call errors when more than one row matches, the error came back as "no role", and `requireAdmin()` redirected to `/`.

Duplicates can be created. The unique key on `user_roles` is `(user_id, role, listing_id)`, and admin rows have `listing_id` NULL. NULLs never match each other, so Grant Admin on someone who is already an admin inserted a second row. Granting admin to a super admin produced the admin + super_admin pair.

Read-only check, 2026-12-01: nobody has two admin rows today (staging 3 admins, prod 1). This bug was waiting to happen; it hasn't locked anyone out yet.

## What Changed

| Where | Change |
| --- | --- |
| `lib/admin/guard.ts` | `getAdminRole` reads every admin-type row and returns the strongest (`super_admin`, then `admin`) through the new `highestAdminRole`. `requireAdmin`, `getAdminSession` and the header all use it. |
| `lib/actions/admin/manageAdminRole.ts` | Grant Admin first checks for an existing `admin` or `super_admin` row and returns "User already has the admin role." instead of inserting a second one. |

**Tests:** `tests/admin-role-guard.test.ts` has 10 tests:

- two admin rows;
- admin + super_admin;
- no rows;
- `requireAdmin` lets a two-row admin in and still sends a non-admin home;
- `getAdminSession`;
- Grant refuses a second row, refuses admin on top of super_admin, and still grants to a new admin.

The role-lookup tests fail on the old code. Full unit suite: 6,483 passing.

## Left As Is

- **A database guard:** a partial unique index `(user_id, role) WHERE listing_id IS NULL`. It would block duplicates at the database, but it needs a migration (GATE-DATA). The code fix above is enough, since the app is the only writer.
- `setOnboardingRole` has the same `.maybeSingle()` pattern on `supporter` / `owner` rows. It doesn't affect admin access and is left for a later ticket.
