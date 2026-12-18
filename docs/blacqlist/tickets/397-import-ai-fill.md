# Ticket 397: Import AI Fill Pass

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #625 `f09da915` 2026-12-18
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

## As Built

- **Main button, rules only:** `lib/import/bookingLinks.ts` reads links, then embeds, then `data-url`, on every page read. Calendly, Acuity, Vagaro, Booksy, StyleSeat, GlossGenius, Square Appointments, OpenTable and Resy give Book; Toast gives Order; a Shopify store gives Shop. A service's own home page never counts. The AI never picks a button or a link.
- **Fill pass:** `lib/ai/siteFill.ts` (pure: prompt vars, JSON schema, parse, mock, precedence) and `lib/ai/siteFillRun.ts` (server: kill switch, 10 a day per owner, monthly ceiling, audit row, redaction, one 20 s try).
  - Site text is sanitized line by line, so contacts and the owner's name never reach the model and lines stay apart.
  - Each field is checked alone; a bad row is dropped, never the whole answer. Prices must hold a digit. Hours must parse as a full week.
  - Tagged hours and a found About always beat the AI.
- **Spend:** a fill counts as its own worst case in `withinMonthlyCeiling` (a third count query; fails closed).
- **Where it runs:** only the owner's `readMySiteAction`, behind `FEATURE_IMPORT_FULL_FILL`. Step 0 gets no AI. If the pass is skipped or fails, the import returns the tagged rows and the rules button, with a Sentry breadcrumb.
- **Not yet shown:** the result rides back as `fill`; the review rows and saves are 398.

