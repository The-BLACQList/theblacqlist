# 480: Review card tidy

**Founder, 23 Dec 2026:** ticketed from the guide workshop.

## What changed

- **`EntityReviewsSection`:** the lettered avatar disc is gone. The reply label is "Response from the Owner".
- **The chapters layout** (`chapters/parts.tsx`) had no disc. Its label said "Response From the Owner"; it now has "from" in lowercase, as `title-case.md` rule 2 says.
- `components/signed-in/kit/ReviewCard.tsx` is the admin queue card, not a member review, so it is unchanged.

## Checks

- `tests/review-dates-479-480.test.ts`.
- Preview at 390 and 1440: there is no disc, and the reviewer row still lines up.
