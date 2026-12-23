# 480: Review card tidy

**Founder, 23 Dec 2026:** ticketed from the guide workshop.

## What to build

In `components/entity-page/ReviewList.tsx` and `components/signed-in/kit/ReviewCard.tsx`:
- remove the lettered avatar disc;
- label the owner's reply "Response from the Owner", in Title Case.

## Checks

- Vitest or snapshot for the label.
- Preview at 390 and 1440: there is no disc, and the reviewer row still lines up.
