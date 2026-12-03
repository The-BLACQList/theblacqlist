# Ticket 314: Subcategory-Only Filing

**Status:** Merged #461 (`0fda2c1`) 2026-12-03, founder "yes 1, 2, 3". Prod deploy success; `/api/health` 200. Code only, no migration (DB guard shipped in 315).

## Why

Founder 2026-12-03 (category tree reshape, tickets 313–317): a business is filed on a subcategory ("Restaurants"), never on a top-level group ("Food & Dining"). A page on a group shows under every group filter but under no subcategory, and the directory can't say what it is.

On `main` (3031d4f) several paths saved a page on a group:

- `createListingAction` accepted any active category.
- The quick start's guide search ranks groups too: "dining" gives **Food & Dining** as the best match, and "Yes, List Me Here" saved the page there. "food", "beauty", "legal", "automotive" and "technology" all put a group in the top three.
- "Use This" on the finish view's category card (`applyDraftCategoryAction`) accepted a group, and the written-help candidates came from the same search.
- The event form offered "All {Group}" in every group.
- `/admin/category-requests` "Move to" offered "{Group} (whole group)". "Add" made the new category with no `display_order` and only the `local` level, and a request with no group made a new top-level group.

## What Changed

| Where | Change |
| --- | --- |
| `lib/categories/leaf.ts` (new) | `isSubcategory`, `isTopLevelGroup`, `pickInsideGroupMessage(group)` ("Pick the closest match inside Food & Dining."), and `assertSubcategory` / `assertTopLevelGroup`, which load one row with the caller's client and refuse a missing or inactive category. |
| `lib/actions/listings/createListing.ts` | Every page except a job must be on a subcategory (`category_id` field error names the group). A page with a new category suggestion is the one exception, and its category must then be a group ("Pick the closest group for your new category."), since that row is the request's `parent_category_id`. Creator checks run first, unchanged. |
| `lib/actions/ai/onboardingDrafts.ts` | "Use This" on an existing category refuses a group with the same message. A new category idea still goes under a group. |
| `lib/ai/onboarding.ts` | The written-help candidates are subcategories only; groups stay in the new-idea list. |
| `lib/listings/quickStart.ts` | `subcategoriesOf(groupId)` (A to Z) and `resolveFitPick(cat)`: a subcategory is saved; a group opens its subcategories. |
| `app/add-business/_components/quick-start/FitStep.tsx` | Tapping a group (best match, "Maybe one of these?", or a guide group's list) opens that group: heading is the group name, its subcategories as choices, then **Back** and **Suggest a New Category** (with the group preselected). A best match that is a group reads **See the Choices** instead of **Yes, List Me Here**. The top three matches, the 13 guide groups and Suggest a New Category are unchanged. |
| `components/listings/SubmitEventForm.tsx` | No "All {Group}" option; a group is an `optgroup` heading only, and a group with no subcategories is left out. |
| `lib/actions/admin/reviewCategoryRequest.ts` | **Move to** takes a subcategory only. **Add** puts the new category under a top-level group (an older request saved on a subcategory uses its group; a request with no group is refused), copies the group's `default_level` and `allowed_levels` (read apart through `loadCategoryLevels`, fail-soft, as `tests/business-levels.test.ts` requires), sets `display_order` to the group's highest + 1, and moves the page into it. **Decline** now needs a subcategory too (same check as Move to) and moves the page there; the request is still `declined` and its `created_category_id` records where the page went. |
| `components/admin/CategoryRequestActions.tsx` | "Move to" and the Decline row share one subcategory picker (groups are headings only), preselected only when the page is already on a subcategory. The Decline button reads **Decline and Move** (was "Decline and Leave It Where It Is"), under the label "Or Decline and Move It To". |
| `app/admin/category-requests/page.tsx` | "Moved to" also shows on a declined request that moved the page. |
| `lib/email/templates/category-request-update.tsx` | The declined email says "We moved your page to {Category}, so people can find you there." instead of "Your page stays under…". |
| `lib/categories/leaf.ts` `groupHold` | A page on a top-level group (not a job) is held from going live or into review. Owner message: "Your page is waiting on its new category. We'll publish it once that's decided." Admin message: "This page is on a group. Settle its category request first (Add, Move or Decline)." A failed category read is reported, not guessed. |
| Owner: `submitListingForReview.ts`, `dashboard/updateListingStatus.ts` | **Submit for Review** and **Publish** refuse a page on a group with the owner message. Unpublish is unchanged. |
| Admin: `approveEntity.ts`, `unpublishPage.ts` (Put Back) | **Approve** and **Put Back** refuse a page on a group with the admin message, before any write or the `admin_put_back_page` call. |
| `lib/actions/listings/submitListing.ts` | The unused one-step `submitListingAction` (it creates straight into review) refuses a group like `createListing`. |

Jobs are untouched: Post a Job (`components/jobs/post/StepRole.tsx`) and `postJob` keep "All {Group}", and `groupHold` never holds a job.

Checked and not changed: `resolveQueueItem.ts` only closes a queue row and never changes a listing's status; the paid-job webhook and `reopenClosedJob` are jobs only; `approveClaim` does not change status.

**Tests:**

- `tests/category-leaf.test.ts` (3): the pure checks and the message.
- `tests/create-listing-business.test.ts` (+3, 2 updated): a group is refused and named; a suggestion on a subcategory is refused; a subcategory saves; the suggestion tests now save on a group.
- `tests/ai-onboarding-action.test.ts` (+4): "Use This" on a subcategory, a group refused, a new idea under a group, a new idea under a subcategory refused.
- `tests/review-category-request.test.ts` (new, 13): Move to a subcategory, a group, a retired one; Add under the group with its levels and the next order (and the page moved into it), from an older subcategory request, with no group, with an inactive group, in an empty group, with no level columns (column defaults); Decline and Move to a subcategory (request `declined`, page moved), with nothing picked, with a group, with a retired one.
- `tests/group-hold-314.test.ts` (new, 20): `groupHold` (group, subcategory, job, no or missing category, failed read, the two messages); owner Submit for Review and Publish (group refused, subcategory goes through, job not held, unpublish still works); admin Approve (group refused, subcategory and job approved, failed read publishes nothing) and Put Back (group refused without the database call, subcategory put back); `submitListingAction` (group refused, subcategory saved).
- `tests/admin-page-unpublish.test.ts`: the Put Back fixture answers the new category read.
- `tests/quick-start.test.ts` (+4): a subcategory saves; a group opens its own children A to Z; the "dining" match is a group and opens; no guide answer candidate is a group.
- `tests/create-event-gate.test.ts`: fixture now uses a subcategory.
- Also run: `approve-entity-email`, `approve-entity-owner-claimed`, `job-status-guard`, `included-postings-first`, `ai-onboarding`, `ai-onboarding-generate`, `sorting-guide`, `onboarding-saves`, `onboarding-role`, `onboarding-home-place`, `jobs-switch`, `account-standing-post-guard`.

## Left As Is

- **The database guard.** A trigger that refuses a listing on a group comes in ticket 315, after the existing listings are re-filed. Until then the guard is in the server actions only.
- **Pages already live on a group.** The hold stops new publishes; it does not take down a page that is already published on a group. Re-filing those is 315's job.
