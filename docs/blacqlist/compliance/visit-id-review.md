# Privacy Review: Anonymous Visit Id on Page Visits (Ticket 373)

> **Disclaimer:** This output is informational and does not constitute legal advice. Requirements vary by jurisdiction, business type, and product specifics. Consult a licensed attorney for guidance applicable to your situation before relying on any of the following.

_Reviewed: 2026-12-16 · Reviewer: Privacy agent · Audience: the founder, and counsel if needed · Status: **Signed off by the founder 2026-12-16 ("ok").**_

Jurisdictions assumed: the United States (California users in scope under CCPA/CPRA), with EU visitors possible because the site is not geo-blocked. Same scope as the ticket 142 review (`search-zero-result-log-review.md`).

---

## Why

Friction review D6 (founder yes, 2026-12-16). Today we can't see where signed-out visitors drop off:

- The listing `page_view` is written on the server with no visit id, so visits can't be strung together.
- The health canary's "no sign-ups" rule counts visit ids on `page_view`, so it always counts 0 and can never fire.

---

## What Changes

|                     | Before (live today)                                                                 | After (ticket 373)                                                                                                     |
| ------------------- | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| New event           | None                                                                                | `page_visit`, sent from the browser once per page opened (`components/analytics/VisitBeacon.tsx`)                      |
| Visit id            | `blacq_sid`: a random UUID in sessionStorage, sent with every browser event already | **Same id, nothing new stored.** It is per tab and gone when the tab closes                                            |
| What a row keeps    | n/a                                                                                 | Visit id, time, and a cleaned path. Nothing else                                                                       |
| Path cleaning       | n/a                                                                                 | No query string or hash. Account, dashboard, admin, auth and own-draft pages cut to their first part (`/dashboard`)   |
| Email or phone text | n/a                                                                                 | A path that looks like it holds one is dropped                                                                         |
| User id, IP         | n/a                                                                                 | **Not stored.** The route never looks up the account for this event. A test fails if it does (`tests/visit-id-373.test.ts`) |
| Kept for            | n/a                                                                                 | **90 days.** Nightly job `purge-page-visits` at 03:35 UTC (migration `20261221000000`)                                 |
| Who can read it     | n/a                                                                                 | Service role only. Rows have no `user_id`, so the self-read policy on `analytics_events` never shows them to anyone   |
| Global Privacy Control | n/a                                                                              | Browser sends GPC → no `page_visit` is sent                                                                            |
| `page_view` and owner counts | Unchanged                                                                  | Unchanged                                                                                                              |

---

## Check Against the Policies

| Policy text                                                                                     | Where                          | Does 373 match?                                                                                                                     |
| ----------------------------------------------------------------------------------------------- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| "Log data (… pages visited, time and date of your visit) … We do not retain your raw IP address" | `PrivacyPolicy.tsx:121`        | **Yes.** Pages visited is already disclosed. No IP is kept                                                                          |
| "Usage data (… listings viewed …), stored in anonymized form"                                    | `PrivacyPolicy.tsx:122`        | **Yes.** No account, no IP, a per-tab random id                                                                                     |
| "we use similar technologies like local storage for session management"                          | `CookiePolicy.tsx` §1          | **Gap, now closed. See F1.** `blacq_sid` was never named, and it is analytics, not session management                               |
| "Cookies that build personal behavioral profiles or track you across other websites" (not used)   | `CookiePolicy.tsx` §3          | **Yes.** First party only, one tab only, never shared                                                                               |

---

## Findings

| #   | Finding | Rating | State |
| --- | ------- | ------ | ----- |
| F1  | `blacq_sid` has gone with every browser event (shares, call taps, deal codes, the site tour) since launch, but the Cookie Policy never names it | **Medium** | **In this PR.** New Cookie Policy entry "Page Visits (Our Own Count)" names `blacq_sid` and says what it does. The "Last updated" date moves to the posting day (`COOKIE_POLICY_UPDATE`, change it if merged later). Effective on posting, like tickets 234 and 258. Consult attorney on whether a change notice is needed |
| F2  | A row's string of paths shows how one tab moved through the site. Within one tab that is a small behaviour record | **Low** | Accepted. It ends when the tab closes, carries no account or IP, private pages are cut down, and it is deleted after 90 days |
| F3  | Someone could match a visit id to an account by lining up times with a sign-up or another event that does carry `user_id` and the same `blacq_sid` (other browser events keep both) | **Low** | Accepted, with a rule: nobody joins `page_visit` to user-linked events by visit id. Counts and drop-off rates only. Say so if anyone asks for a per-person view |
| F4  | EU visitors: storing an id on the device for analytics generally needs consent under the ePrivacy rules, unless it fits the narrow audience-measurement exemption some regulators allow (first party, aggregate only, short life) | **Medium** | **Open, for counsel.** The same question already applies to `blacq_sid` today. The design fits the usual exemption conditions (first party, no cross-site, tab-only life, 90-day records, aggregate use). Consult attorney on whether EU visitors need a consent prompt or the exemption is enough |
| F5  | The 90-day job depends on pg_cron on prod, like `purge-search-events` | **Low** | **Unverified until applied.** Apply the migration on staging, then prod; confirm `cron.job` has `purge-page-visits` |
| F6  | Bots that run JavaScript will send page visits too | **Low** | Accepted. It inflates counts a little; no privacy effect. The canary threshold (50 visitors in 2 hours) has headroom |

---

## Sign-Off

- [x] Founder: OK the design above and the Cookie Policy text (F1). 2026-12-16.
- [x] After merge: apply `20261221000000_page_visit_retention.sql` to staging, then prod, and confirm the cron job (F5). Done 2026-12-16; F5 verified on both.
- [ ] Counsel, when engaged: F1 notice question and F4.
