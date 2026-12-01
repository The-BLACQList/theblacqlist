# Ticket 303: Account Standing (Restrict + Ban)

**Status:** Merged #445 (`fc2a908`) 2026-12-01, founder "merge, merge, and run the photo ban". Migration `20261211000000_account_standing.sql` applied to staging and prod 2026-12-01 (prod before the merge). Staging test: Restrict, Lift, Ban and reports all pass; Stripe cancel on ban not tested. Founder kept the six build choices ("keep all six").

## Why

The founder's rules of 2026-12-01: racist or discriminatory language or behavior gets an account banned. Behavior that works against our goal of uplifting Black-owned businesses gets an account restricted. The founder picked:

- **Restrict:** they can't post, but their pages stay up. Their pages leave Discover and search until the restriction is lifted.
- **Ban:** they can't sign in. Everything they posted is hidden. Their pages are marked so they can't be added again. A paid plan is cancelled with no refund. Their data is kept as evidence.
- **Who decides:** a person on our team. Reports and checks only add to the queue. The person gets an email with the reason and one appeal, by replying within 14 days.

Nothing in this ticket restricts or bans anyone automatically.

## What Changed

| Where | Change |
| --- | --- |
| Migration | New `account_standing` table (service role only, one row per account, history in `admin_audit_log`). `account_can_post(uid)` plus restrictive policies on new listings, reviews, owner replies, photos and video, page posts and claims. `listings.discover_hold`, guarded by the `a2_listings_standing_guard` trigger: people can't change it, and a restricted account can't send a page to review or publish it. `messages.hidden_at` and a participant read policy that skips hidden messages. `'conduct'` as a page-hide reason. The report queue CHECK takes `photo_report` and `review_report`. |
| SQL functions | `admin_restrict_account`, `admin_ban_account`, `admin_lift_standing`, `admin_standing_appeal_received`, `admin_end_sessions`. Each runs in one transaction and writes an audit row. Service role only. |
| `lib/account/standing.ts` | `assertCanPost(userId)`. Every posting path calls it right after the sign-in check: reviews, owner replies, new pages and sending to review, job posts, claims, messages, uploads, page posts and site photo import. If the check itself fails, posting is refused (fails closed). |
| `lib/actions/admin/accountStanding.ts` | Restrict, Ban, Lift and Appeal Received. A ban blocks sign-in (`ban_duration: '876000h'`), signs out every session, cancels paid plans with the account-deletion helper (no refund), then sends the email. "Run the Ban Steps Again" repeats the outside steps if one failed, with no second email. |
| `/admin/users/[id]` (new) | The account, its standing and appeal date, the pages it owns, and the Restrict, Ban, Lift and Appeal Received controls. Each needs a reason and a note. Ban needs BAN typed. `/admin/users` shows a Standing column and a Manage link. |
| Reports | "Racist or discriminatory" is a message report reason, first and top priority. A **Report** link on published reviews and owner replies files a `review_report`. New `/admin/reports/reviews`. The message and review report pages link to **Restrict or Ban**, which resolves the report. |
| `/admin/reviews/[id]` | **Remove Review** on published reviews, **Remove Reply** on owner replies (the text is kept in the audit row), and links to restrict or ban the reviewer or the owner. |
| Discover, search, map | Held pages are left out of browse and search, the map, the home page rows, jobs, Cue's results and sponsored placements. The page itself stays reachable by its link. |
| Emails | `account-restricted`, `account-banned`, `account-standing-lifted`. Each gives the reason in plain words, what changed, the appeal date and a link to https://theblacqlist.com/guidelines. |

**Tests:**
- `tests/account-standing.test.ts` has 42 tests: the rules, the can-post check, every admin action, the ban steps and their failures, review reports, single-post removal, the emails, and the Discover filters.
- `tests/account-standing-post-guard.test.ts`: five posting actions stop before any write.
- `tests/migrations/account-standing.test.ts`: the SQL functions and policies. It skips when no local Postgres is running.
- Existing action tests mock the standing check as good standing.

## Left As Is

- **Emails** carry the reason category only, never the admin's note.
- **Email sender** stays the usual no-reply address, with replies going to support@ (the plan said hello@).
- **Restricted accounts** can still edit text already on their pages and dashboard.
- **Messages** have no database backstop policy, because they are written with the service role. The action check covers them.
- **Search counts** can be a little high while a page is held. The faceted search RPC doesn't know about holds, so held pages are dropped when results load.
- **Editorial, guides and vendors** aren't filtered for held pages.
- **Unread counts** may include hidden messages.
- **A claim approved later** for a restricted person doesn't hold that page.
- **Sign-in error** for a banned person is the usual Supabase message.
- **Lifting a ban** leaves removed reviews, removed replies, hidden messages and the messaging suspension as they are. Pages come back one at a time through Put Back.
- **Admins** can't act on themselves or on other admins.
- **A ban on a page in review** sets it back to draft with the do-not-re-add mark.
- **A restricted owner's sponsored placement** is skipped, not refunded.
- **Owners** can report reviews on their own page. They can't report their own reply.
- **Report reason labels** stay in sentence case, as in the existing list.
- **Out of scope:** automatic AI text flags (ticket 081), an automatic threshold, and a public "banned" label.
- [Needs professional review] The no-refund line on a ban rests on Terms §13.
