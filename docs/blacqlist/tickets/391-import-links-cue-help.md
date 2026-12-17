# Ticket 391: Owner Link Fixes and Cue Help for the Import

**Phase:** V1.5 · **Priority:** P2 · **Status:** Planned
**Depends on:** none.
**Gates:** none; ships on merge. No migration.
**Decision record:** founder, 2026-12-17, website import workshop: "ship the fixes".

## Scope

- **`components/jobs/PostingChecklist.tsx`:** "Already listed? Find and claim it" goes to `/claim` (today `/add-business`).
- **`components/account/ResumeCard.tsx`:** resume links go to `/add-business?as=business`, so owners skip the What Are You Adding? chooser.
- **`lib/ai/cue/owner/help.ts` (`import_site`):** describe both places: the first step of Add Your Business for a new page, and Import from My Website on Edit content for a page you own. Today's text says it is "at the top of Edit content", which is not where it sits.

## Tests

- The two link targets.
- The Cue help text names both places.
