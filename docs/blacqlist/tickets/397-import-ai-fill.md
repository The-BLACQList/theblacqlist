# Ticket 397: Import AI Fill Pass

**Phase:** V1.5 · **Priority:** P1 · **Status:** Planned
**Depends on:** 396.
**Gates:** `FEATURE_IMPORT_FULL_FILL`. No migration.
**Decision record:** founder, 2026-12-18, editor and import workshop (`docs/blacqlist/product/editor-todo-full-fill-plan.md`).

## Problem

`lib/import/read-site.ts` only copies tagged data. Services, plain-text hours, tagline, founded year, price range, FAQs, search text and the main button are never filled.

## Scope

- A new `site_fill` agent in `lib/ai/agents.ts` (`modelTier: 'fast'`) with its prompt in `lib/ai/prompts.ts`. It takes the combined `siteText` and the page type and returns strict JSON:
  - services: `[{name, description, price_display}]`
  - hours, from plain text
  - tagline
  - founded_year
  - price_range
  - faqs: `[{question, answer}]`
  - meta_title and meta_description
  - about, only when the site has none
- Tagged data from `read-site.ts` always wins over the AI's.
- The main button comes from rules first: booking and order hosts (Calendly, Square, Acuity, Vagaro, Booksy, StyleSeat, OpenTable, Resy, Toast, Shopify) map to the existing button types.
- Runs on every plan, Free included (founder pick). Writing help in the editor stays paid.
- Output is checked against the schema. Hours must parse into `WeeklyHours`. Prices stay text.
- If the AI fails or times out, the import still returns the rule-based rows, with a Sentry breadcrumb.

## Tests

- Schema guard, precedence, failure fallback, CTA host map (mocked model).
