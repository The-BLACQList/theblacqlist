# Ticket 393: Claim Email and /claim Point to the Import

**Phase:** V1.5 · **Priority:** P1 · **Status:** Planned
**Depends on:** 392's `?fill=1` (works with its flag off).
**Gates:** none; ships on merge. No migration.
**Decision record:** founder, 2026-12-17, website import workshop: the email leads with "Your Page Is Yours. Fill It In From Your Website."

## Scope

- **Claim-approved email** (`lib/email/templates/claim-approved.tsx`, subject in `lib/actions/admin/approveClaim.ts`):
  - Subject: **Your Page Is Yours. Fill It In From Your Website.**
  - Preview: "Paste your website and we'll bring in your hours, phone, about and photos."
  - Heading: "Your page for {listing} is yours."
  - Line: "Paste your website or Linktree and we'll bring in your hours, phone, about and photos. You pick what stays."
  - Main button **Fill In My Page** → `/dashboard/pages/{id}/edit?fill=1`. Today's dashboard button becomes the second one (**Go to My Dashboard**). Share Your Page (359) and Post a Job stay.
- **/claim** (`app/(public)/claim/page.tsx`): the no-results box and the line under the search both say **Not Listed Yet?** "Paste your website and we'll start your page." with **Start From My Website** → `/add-business?as=business`.

## Tests

- The email's subject, main link and Title Case.
- The /claim copy and link.
