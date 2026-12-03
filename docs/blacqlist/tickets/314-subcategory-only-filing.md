# Ticket 314: Subcategory-Only Filing

**Status:** PR open. Code only, no migration.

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
| `lib/actions/admin/reviewCategoryRequest.ts` | **Move to** takes a subcategory only. **Add** puts the new category under a top-level group (an older request saved on a subcategory uses its group; a request with no group is refused), copies the group's `default_level` and `allowed_levels`, and sets `display_order` to the group's highest + 1. |
| `components/admin/CategoryRequestActions.tsx` | "Move to" lists subcategories only, and preselects the page's category only when it is a subcategory. |

Jobs are untouched: Post a Job (`components/jobs/post/StepRole.tsx`) and `postJob` keep "All {Group}".

**Tests:**

- `tests/category-leaf.test.ts` (3): the pure checks and the message.
- `tests/create-listing-business.test.ts` (+3, 2 updated): a group is refused and named; a suggestion on a subcategory is refused; a subcategory saves; the suggestion tests now save on a group.
- `tests/ai-onboarding-action.test.ts` (+4): "Use This" on a subcategory, a group refused, a new idea under a group, a new idea under a subcategory refused.
- `tests/review-category-request.test.ts` (new, 8): Move to a subcategory, a group, a retired one; Add under the group with its levels and the next order, from an older subcategory request, with no group, with an inactive group, in an empty group.
- `tests/quick-start.test.ts` (+4): a subcategory saves; a group opens its own children A to Z; the "dining" match is a group and opens; no guide answer candidate is a group.
- `tests/create-event-gate.test.ts`: fixture now uses a subcategory.
- Also run: `ai-onboarding`, `ai-onboarding-generate`, `sorting-guide`, `onboarding-saves`, `onboarding-role`, `onboarding-home-place`, `jobs-switch`, `account-standing-post-guard`.

## Left As Is

- **The database guard.** A trigger that refuses a listing on a group comes in ticket 315, after the existing listings are re-filed. Until then the guard is in the server actions only.
- **A page with a pending suggestion waits on the group.** It is created as a draft, as before. Nothing stops the owner from submitting it for review, or an admin from approving it, while the request is still pending, so it can go live on the group. Not redesigned here.
- **Decline.** "Decline and Leave It Where It Is" leaves the page on its group. Once 315's guard lands, Decline will need to move the page to a subcategory too (the same picker as Move to).
- `lib/actions/listings/submitListing.ts` (`submitListingAction`) checks only that the category exists. Nothing imports it.
