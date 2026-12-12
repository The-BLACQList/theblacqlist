# Ticket 212: A brand claims its directory entry and attests

**Phase:** V1.5 · **Priority:** P2 · **Status:** Merged #528 `f7556450` (+ #529 `c665072d`) into `staging/shop` (not main), 2026-12-11
**Depends on:** 211
**Gates:** one small migration after all (a claims table, see Built), staging first under GATE-DATA. The attest wording follows the #248 Terms §4 pattern. `[Needs professional review]` Counsel should approve the attest text before it goes live.
**Decision record:** 2026-11-08, Q1 C. The brand attests in order to claim its entry.

## Why

A directory entry starts from a source the founder found. Once the brand claims it, the brand keeps its own price range, products and stockists current. That's what keeps "Reported by the brand · updated {date}" honest.

## Scope

In:
- **On a directory brand's public product page** (217), a quiet link at the foot: "Is this your brand? Claim it".
- **The claim flow** needs a sign-in. It has three parts:
  - a short form: role at the brand, and a work email or the brand site's contact email;
  - the attest checkbox, reusing the #248 wording family: the person confirms they're authorized to speak for the brand, and that the ownership details are true;
  - submit.
  Saving it writes `claimed_by`, `attested_at` and `attest_version`, but only after founder approval.
- **Admin queue** at `/admin/marketplace/directory/claims`. The founder can approve or decline, with a preset reason.
  - Apply the same rule as ticket 159: approval refuses to overwrite a different `claimed_by`.
  - The claim waits in a `pending` state. Store it in the existing claims table if its shape fits. If it doesn't, the PR says why, and the new table goes through GATE-DATA.
- **Once approved,** the claimant sees a "Your brand" card on `/dashboard`. From there they can edit the brand description, products and price ranges. Stockists come in 213.

Out:
- Emails about claim status. Those are GATE-COMMS and get their own ticket if wanted. The dashboard card shows the status.
- Turning a directory brand into a paid storefront. They can list a page through `/add-business` as today.

## Checks

- A second person can't claim a brand that's already claimed. Approval refuses it, as in 159, with a unit test.
- A declined claim leaves the brand untouched.
- The claimant's edits to a price range still pass the 211 CHECK.
- Signed out, the claim link sends the shopper to sign in and back again.

## Built (2026-12-11)

- **Migration** `20261230000000_directory_brand_claims.sql`, applied to staging on 11 Dec. The down block is in the file's header.
  - **Why a new table, not `claims`:** `claims.listing_id` is NOT NULL and points at listings, and approving one makes the person a page owner (`user_roles`, `trust_tier`). A directory brand is not a listing and claiming it grants no page, so it gets `directory_brand_claims`.
  - One open claim per person per brand (unique partial index). A declined claim must carry a reason (CHECK).
  - `directory_brands.brand_updated_at`: set by the brand's own edits only, so 217 can say "updated {date}" from the brand, not from admin edits.
  - `approve_directory_brand_claim()` approves in one transaction, service role only. It refuses a brand held by someone else (`owner_conflict`, the 159 rule) and leaves the claim pending and the brand untouched.
  - RLS: the claimant reads their own claims; nobody writes through the API.
- **Claim page** `/claim/brand/[slug]`, behind `marketplaceOpen`, listed brands only. Signed out, `proxy.ts` sends the person to sign in and back. States: the form, "We're Checking Your Claim", "You Manage This Brand", "This Brand Has an Owner".
  - Form: role (Owner, Manager, Authorized Agent), work email, attest box, captcha. Account Standing and 3 claims per 24 hours apply, as for page claims.
  - **Attest text** (`brand-claim-v1`): "I own or run {Brand}, or I'm authorized to speak for it. What I entered is accurate, and I'll keep its details current." Links to Terms §4. `[Needs professional review]` before 212 is public. It never asks anyone to state their race.
- **The link** `components/marketplace/ClaimBrandLink.tsx`, "Is This Your Brand? Claim It". It hides once the brand has an owner. Nothing renders it yet: its spot is the 217 product page.
- **Admin queue** `/admin/marketplace/directory/claims`, linked from the admin Shop page and Brand Directory. Shows the person, role, email and the brand's website side by side. Approve, or Decline with a preset reason: We Couldn't Match You to the Brand, The Email Isn't Linked to the Brand, The Brand Already Has an Owner, Contact Us for Details. Both are audit-logged.
- **Your Brand card** on `/dashboard`, on both branches (with or without a business page): the brand with Edit Your Brand, a claim being checked, or a decline from the last 30 days with its reason.
- **Edit page** `/dashboard/brand/[brandId]`: brand description, website, city and state; each product's description, size and price range. The price range is checked before the write with the 211 rule. Department, type, photos and Listed/Hidden stay with the founder. Adding new products is not in 212: the page says to contact us.
- **Tests:** `tests/migrations/directory-brand-claims.test.ts` (7, real Postgres) and `tests/brand-claims-212.test.ts` (20).
