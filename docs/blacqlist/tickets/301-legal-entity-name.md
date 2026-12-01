# Ticket 301: Legal Entity Name Is BLACQList, LLC

**Status:** Merged #441 (`fdd3782`) 2026-12-01 on the founder's OK; production deploy Ready 19:19 UTC. Code and docs only, no migration.

## Why

Ops (2026-12-01): the Georgia Secretary of State record names the company **BLACQList, LLC**. Control number 20174368, Active/Compliance, formed 7/31/2020. The founder checked the record that day and is filing the trademark under that name. The site called the company "The BLACQList, LLC". The brand stays "The BLACQList" everywhere else.

Numbers 299 and 300 are not used: ticket 298 records them as ideas the founder turned down.

## What Changed

The company name, in every place the site states it:

- Privacy §11, contact block: "operated by BLACQList, LLC".
- Terms §9, DMCA agent line: "Our designated agent for copyright notices is BLACQList, LLC".
- Terms §16, contact block: "operated by BLACQList, LLC".
- Policy-update email footer (`lib/email/templates/policy-update-notice.tsx`): the address line.
- Business invite address (`lib/spend/unlisted.ts`, `BUSINESS_INVITE_ADDRESS`). It is shown in the business invite email footer and in the admin invite preview.

The "Last updated" date on Privacy and Terms moves to December 1, 2026 (founder, 2026-12-01: "yes"). The dates are `PRIVACY_PROVIDERS_UPDATE` and `TERMS_PAID_PLANS` in `lib/legal/policyUpdate.ts`. Cookies doesn't name the company, so its date stays.

The brand guard (`tests/brand-name-the.test.ts`):

- It allows "BLACQList, LLC".
- A new check fails if "The BLACQList, LLC" comes back in app, components or lib. It failed on main's copy and passes on this branch.

The legal docs that state the current name now say BLACQList, LLC, with a ticket 301 note:

- `founder-legal-details-howto.md`
- `privacy-terms-compliance-review.md`
- `marketplace/README.md`
- `marketplace/counsel-and-cpa-packet.md`
- `marketplace/ip-and-counterfeit-takedown.md`
- `marketplace/seller-agreement.md`
- `marketplace/stripe-connect-application.md`

## Not Changed

- **The footer and the email © lines.** They say "© The BLACQList. All rights reserved." That is the brand, not the company name, so they stay.
- **Stripe.** The code sets no statement descriptor or business name. The descriptor (BLACQLIST) and the business name live in the Stripe dashboard.
- **Records of what was filed.** Ticket 102, the QA sign-off and the attorney redline say what was filed at the time, so they keep the old wording.
- **The policy notice email.** Not sent. Only the company's name changed.

## Founder Follow-Ups

- **DMCA directory.** Registration DMCA-1074879 was filed as "The BLACQList, LLC". Amend it at dmca.copyright.gov to BLACQList, LLC so it matches the Terms.
- **Stripe.** The legal business name in Stripe was set to "The BLACQList, LLC" on 2026-11-14. It must match the IRS record for the EIN. Check the IRS letter (CP 575 or 147C) and change the name in Stripe if it differs.
- **Counsel packet.** The operator name for the marketplace drafts is now BLACQList, LLC.

## Checks

- `npx vitest run tests/brand-name-the.test.ts tests/unlisted-businesses.test.ts`
- `npx tsc --noEmit -p .`
