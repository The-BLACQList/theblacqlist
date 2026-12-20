/**
 * The agent registry — the single place that says what an AI agent is allowed to
 * write, which prompt it uses, and how much model it deserves.
 *
 * ── Why a registry and not a switch ─────────────────────────────────────────
 * Three separate things have to agree for a suggestion to be safe: the prompt
 * template it was generated from, the `suggestion_type` CHECK value the database
 * will accept, and the listing field it is eventually allowed to overwrite. When
 * those three live in three different files they drift, and the failure mode is
 * a suggestion generated from the SEO-title prompt being applied to the business
 * description. Here they are one row and cannot disagree.
 *
 * ── Not every suggestion is applicable ──────────────────────────────────────
 * `applyTarget: null` is a deliberate value, not a gap. A social caption has no
 * listing field to become — it is copy the owner takes elsewhere. An analytics
 * summary is a reading of data, not content. `applySuggestion` refuses those
 * types rather than guessing a destination, so a future agent added without an
 * apply target fails closed instead of writing somewhere plausible.
 *
 * ── The model is chosen in one place ────────────────────────────────────────
 * Each agent declares a `modelTier`, how much quality the task needs. The tier
 * maps to a model id in `MODEL_BY_TIER` below, so changing models is a one-line
 * edit that the spending ceiling's price table (`spend.ts`) has to follow.
 */

import type { GatedFeature } from '@/lib/stripe/features'

import type { ItemKind } from './itemFacts'
import { AGENT_PROMPT_MAP, type PromptTemplateKey } from './prompts'

/** How much model the task needs. Mapped to a model id in `MODEL_BY_TIER`. */
export type ModelTier = 'fast' | 'quality'

/** A listing field a suggestion may be applied to, or null for copy-only output. */
export type ApplyTarget =
  | { table: 'listings'; column: 'meta_title' | 'meta_description' }
  | { table: 'listing_details_business'; column: 'description' }
  | null

export interface AgentDefinition {
  /** Stable key. Written to `ai_generation_requests.agent_type`. */
  agentType: string
  /** Prompt template. Must exist in AGENT_PROMPT_MAP. */
  templateKey: PromptTemplateKey
  /** Must be one of the `ai_suggestions.suggestion_type` CHECK values. */
  suggestionType: string
  /** Owner-facing name. */
  label: string
  /** One line the owner reads before spending a request on it. */
  blurb: string
  modelTier: ModelTier
  applyTarget: ApplyTarget
  /** Hard ceiling on accepted output, in characters. */
  maxOutputChars: number
  /**
   * Ticket 242: the plan feature this agent needs. Absent means
   * `ai_suggestions` (Starter and up). Product, service, event and job
   * write-ups need `ai_item_writeups` (Growth and up).
   */
  gate?: Extract<GatedFeature, 'ai_suggestions' | 'ai_item_writeups'>
  /**
   * Ticket 242: the one thing this agent writes about. A request for it is
   * refused without an item of this kind (lib/ai/requestSuggestion.ts).
   * Absent for page-level help.
   */
  item?: ItemKind
}

/**
 * The agents active in mock mode, in the order they are offered to an owner.
 *
 * The first five match the V2 Mock set in `docs/blacqlist/ai/ai-agent-roadmap.md`.
 * Ticket 242 added review replies, Happening Now posts and write-ups for
 * products, services, events and jobs. Adding one means adding a row here, a mock response, and a test;
 * it does not mean touching the provider.
 */
export const AI_AGENTS: readonly AgentDefinition[] = [
  {
    agentType: 'seo_coach_title',
    templateKey: 'SEO_TITLE',
    suggestionType: 'seo_title',
    label: 'SEO title',
    blurb: 'A search-friendly page title under 60 characters.',
    modelTier: 'fast',
    applyTarget: { table: 'listings', column: 'meta_title' },
    maxOutputChars: 120,
  },
  {
    agentType: 'seo_coach_description',
    templateKey: 'SEO_DESCRIPTION',
    suggestionType: 'seo_description',
    label: 'SEO description',
    blurb: 'The 140–160 character summary search engines show under your title.',
    modelTier: 'fast',
    applyTarget: { table: 'listings', column: 'meta_description' },
    maxOutputChars: 320,
  },
  {
    agentType: 'listing_description',
    templateKey: 'LISTING_DESCRIPTION',
    suggestionType: 'listing_description',
    label: 'Business description',
    blurb: 'Two or three short paragraphs on what you do and why to come to you.',
    modelTier: 'quality',
    applyTarget: { table: 'listing_details_business', column: 'description' },
    maxOutputChars: 2000,
  },
  {
    agentType: 'social_caption_instagram',
    templateKey: 'SOCIAL_CAPTION_INSTAGRAM',
    suggestionType: 'social_caption',
    label: 'Instagram caption',
    blurb: 'A caption for sharing your page, with hashtags. Copy it out to post.',
    modelTier: 'fast',
    // Copy-only: there is no listing field that is "your Instagram caption".
    applyTarget: null,
    maxOutputChars: 600,
  },
  {
    agentType: 'analytics_explainer',
    templateKey: 'ANALYTICS_SUMMARY',
    suggestionType: 'analytics_summary',
    label: 'Analytics summary',
    blurb: 'Plain-language read on your last 30 days, and one thing to try next.',
    modelTier: 'quality',
    // A reading of your own data. Nothing to apply.
    applyTarget: null,
    maxOutputChars: 800,
  },
  // ── Ticket 242: AI help for one thing on the page ──────────────────────────
  // None of these has an apply target: "Use this" puts the text in the form
  // and the owner's own Send or Save stores it. Nothing posts by itself.
  {
    agentType: 'review_response',
    templateKey: 'REVIEW_RESPONSE',
    suggestionType: 'review_response',
    label: 'Review reply',
    blurb: 'A warm reply to one review. It is sent only when you press Send.',
    modelTier: 'fast',
    applyTarget: null,
    maxOutputChars: 600,
    item: 'review',
  },
  {
    agentType: 'happening_now_post',
    templateKey: 'HAPPENING_NOW_POST',
    suggestionType: 'post_text',
    label: 'Happening Now post',
    blurb: 'A headline and one more line for your news.',
    modelTier: 'fast',
    applyTarget: null,
    maxOutputChars: 320,
    item: 'post',
  },
  {
    agentType: 'offering_description',
    templateKey: 'OFFERING_DESCRIPTION',
    suggestionType: 'product_description',
    label: 'Product or service description',
    blurb: 'A short description of one thing you sell.',
    modelTier: 'fast',
    applyTarget: null,
    maxOutputChars: 600,
    gate: 'ai_item_writeups',
    item: 'offering',
  },
  {
    agentType: 'event_description',
    templateKey: 'EVENT_DESCRIPTION',
    suggestionType: 'event_description',
    label: 'Event description',
    blurb: 'What your event is and why to come.',
    modelTier: 'fast',
    applyTarget: null,
    maxOutputChars: 1200,
    gate: 'ai_item_writeups',
    item: 'event',
  },
  {
    agentType: 'job_description',
    templateKey: 'JOB_DESCRIPTION',
    suggestionType: 'job_description',
    label: 'Job description',
    blurb: 'What the role is and who would fit.',
    modelTier: 'fast',
    applyTarget: null,
    maxOutputChars: 1500,
    gate: 'ai_item_writeups',
    item: 'job',
  },
] as const

/**
 * The /add-business drafts agent (ticket 128). Deliberately NOT in `AI_AGENTS`:
 * it is not offered on the dashboard, it never writes an `ai_suggestions` row,
 * and the owner applies each draft through the ordinary save path by tapping
 * "Use this". It runs through `generate()` so it gets the same audit row,
 * ceiling, redaction and validation as every other agent.
 *
 * `suggestionType` is never written anywhere. It exists to satisfy the shape.
 * `maxOutputChars` covers the five drafts as one JSON object (the longest legal
 * answer is about 750 characters) with room for the keys.
 */
export const ONBOARDING_AGENT: AgentDefinition = {
  agentType: 'onboarding_drafts',
  templateKey: 'ONBOARDING_DRAFTS',
  suggestionType: 'none',
  label: 'Page drafts',
  blurb: 'A category, tagline, about and search text to start your page.',
  modelTier: 'fast',
  applyTarget: null,
  maxOutputChars: 1200,
}

/**
 * Written to `ai_generation_requests.prompt_version` for the drafts agent. It
 * has its own counter because its template changes on its own schedule.
 */
export const ONBOARDING_PROMPT_VERSION = 'ONBOARDING_DRAFTS@1'

/**
 * The home page visitor guide (ticket 146). It maps a visitor's words to our
 * own filters (a category, a city, a few of their words, open now, a help page)
 * and never writes text a visitor reads. It runs through
 * `lib/actions/ai/guide.ts`, not `generate()`: there is no listing, no owner and
 * no suggestion, so it has its own caps (per IP, plus a share of the monthly
 * budget) and writes an audit row with no listing and no user.
 *
 * `maxOutputChars` covers one small JSON object. The longest legal answer is
 * about 200 characters.
 */
export const GUIDE_AGENT: AgentDefinition = {
  agentType: 'visitor_guide',
  templateKey: 'VISITOR_GUIDE',
  suggestionType: 'none',
  label: 'Visitor guide',
  blurb: 'Turns what a visitor needs into search filters.',
  modelTier: 'fast',
  applyTarget: null,
  maxOutputChars: 400,
}

/** Written to `ai_generation_requests.prompt_version` for the visitor guide. */
export const GUIDE_PROMPT_VERSION = 'VISITOR_GUIDE@2'

/**
 * The import's fill pass (ticket 397): reads the text of an owner's own site
 * and returns services, hours, questions and the rest as draft rows for the
 * review sheet. Runs through `generateSiteFill` (lib/ai/siteFillRun.ts), never
 * `generate()`: no suggestion row, its own caps, every plan (founder pick
 * 2026-12-18). Its prompt is far longer than a page agent's, so spend.ts
 * prices it on its own and charges its rows in units, like Cue.
 */
export const SITE_FILL_AGENT: AgentDefinition = {
  agentType: 'site_fill',
  templateKey: 'SITE_FILL',
  suggestionType: 'none',
  label: 'Website fill',
  blurb: "Reads the owner's own site for services, hours and questions to review.",
  modelTier: 'fast',
  applyTarget: null,
  maxOutputChars: 6000,
}

/** Written to `ai_generation_requests.prompt_version` for the fill pass. */
export const SITE_FILL_PROMPT_VERSION = 'SITE_FILL@2'

/**
 * Cue, the site assistant (tickets 147, 148 and 169). Since ticket 169 it is a
 * streaming chat that searches with tools and answers in its own words; the
 * loop lives in `lib/ai/cue/` and runs through `app/api/cue/route.ts`. This
 * entry names it in the audit rows and the admin list. Its prompt is
 * `cueSystem` in `lib/ai/cue/prompt.ts`, its bounds are in
 * `lib/ai/cue/limits.ts`, and the spend ceiling prices a message from those
 * (`cueMessageUnits`), not from `maxOutputChars`. It shares the guide's
 * budget share.
 */
export const ASSISTANT_AGENT: AgentDefinition = {
  agentType: 'visitor_assistant',
  templateKey: 'VISITOR_ASSISTANT',
  suggestionType: 'none',
  label: 'Visitor assistant',
  blurb: 'Answers visitors in a chat, from our own listings.',
  modelTier: 'fast',
  applyTarget: null,
  maxOutputChars: 1600,
}

/**
 * Cue for business owners (ticket 203): a side panel on the dashboard that
 * answers how-to questions, reads the owner's own page, links to where to fix
 * things and asks the writing-help agents above for drafts. Like the visitor
 * Cue it runs its own loop (`lib/ai/cue/owner/`, `app/api/cue/owner/route.ts`),
 * never `generate()` itself, and the ceiling prices a message in
 * `cueMessageUnits`. Its audit rows carry no listing, so a chat never uses up
 * a page's writing allowance; the drafts it asks for do, through the normal path.
 */
export const OWNER_CUE_AGENT: AgentDefinition = {
  agentType: 'owner_cue',
  templateKey: 'OWNER_CUE',
  suggestionType: 'none',
  label: 'Owner assistant',
  blurb: 'Helps owners with their dashboard and page, and asks for drafts they approve.',
  modelTier: 'fast',
  applyTarget: null,
  maxOutputChars: 1600,
}

/**
 * Tell Us Your Day on the Saturday planner (ticket 414). A member says what
 * they want from Saturday; the model picks a day length, a start, Drive or
 * Walk and stops from a numbered list of places near them. Our own code builds
 * the times and writes every word shown. Behind FEATURE_SATURDAY_AI.
 */
export const SATURDAY_AGENT: AgentDefinition = {
  agentType: 'saturday_planner',
  templateKey: 'SATURDAY_PLAN',
  suggestionType: 'none',
  label: 'Saturday planner',
  blurb: "Picks stops for a member's Saturday from places near them.",
  modelTier: 'fast',
  applyTarget: null,
  maxOutputChars: 400,
}

/** Written to `ai_generation_requests.prompt_version` for Tell Us Your Day. */
export const SATURDAY_PROMPT_VERSION = 'SATURDAY_PLAN@1'

export function findAgent(agentType: string): AgentDefinition | undefined {
  return AI_AGENTS.find((a) => a.agentType === agentType)
}

/** The plan feature an agent needs (ticket 242). Starter's `ai_suggestions` unless it says otherwise. */
export function agentGate(agent: AgentDefinition): 'ai_suggestions' | 'ai_item_writeups' {
  return agent.gate ?? 'ai_suggestions'
}

/**
 * Tier → model id. Founder decision at GATE-SPEND, 2026-10-15: Claude Haiku 5.5
 * for every tier. These are short, tightly specified copy tasks, and Haiku 5.5
 * handles them at a tenth of a cent or less per call.
 *
 * A model id here is not enough to start spending. `resolveProvider` also needs
 * `ANTHROPIC_API_KEY` and `AI_MONTHLY_CEILING_USD`; without both it runs the
 * mock. If you change a model, update `PRICE_PER_MTOK` in spend.ts with it.
 */
export const MODEL_BY_TIER: Record<ModelTier, string | null> = {
  fast: 'claude-haiku-5-5',
  quality: 'claude-haiku-5-5',
}

/** The model label written to the audit row when no real provider ran. */
export const MOCK_MODEL = 'mock-v1'

/**
 * Written to `ai_generation_requests.prompt_version`. @2 (2026-10-15): neutral
 * ownership wording and the shared system prompt. @3 (2026-10-15): the SEO
 * title asks for exactly one line, after a staging run returned an over-long
 * answer one time in five.
 */
export function promptVersionOf(agent: AgentDefinition): string {
  return `${agent.templateKey}@${PROMPT_VERSION_OVERRIDES[agent.templateKey] ?? 3}`
}

/**
 * Templates changed since @3. LISTING_DESCRIPTION@4 (2026-11-13): paragraphs,
 * search words, services, attributes and the owner's website text, and no
 * longer refuses a thin page. REVIEW_RESPONSE@4 (ticket 242, 2026-11-21): first
 * used, with the review treated as information and no em dashes.
 */
const PROMPT_VERSION_OVERRIDES: Partial<Record<AgentDefinition['templateKey'], number>> = {
  LISTING_DESCRIPTION: 4,
  REVIEW_RESPONSE: 4,
}

// Fails the build (via the test suite) if an agent names a template that the
// prompt map does not route. The map is the contract prompts.ts documents.
export function agentsWithUnroutedTemplates(): string[] {
  return [...AI_AGENTS, ONBOARDING_AGENT, GUIDE_AGENT, ASSISTANT_AGENT, OWNER_CUE_AGENT, SITE_FILL_AGENT, SATURDAY_AGENT].filter((a) => AGENT_PROMPT_MAP[a.agentType] !== a.templateKey).map(
    (a) => a.agentType
  )
}
