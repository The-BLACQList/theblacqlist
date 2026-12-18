import { SERVER_ONLY_EVENTS } from '@/lib/analytics/constants'
import type { ReadFailure } from '@/lib/import/siteImportCore'
import type { SiteFill } from '@/lib/ai/siteFill'

// =============================================================================
// Website import events (ticket 390)
// =============================================================================
// Where the import was used and how the read ended. Pure, so client and server
// share one list. Never the address or its host.
// =============================================================================

// 'services' (ticket 401): the Services card reading the page's own site.
export const IMPORT_SURFACES = ['step0', 'edit', 'finish', 'services'] as const
export type ImportSurface = (typeof IMPORT_SURFACES)[number]

/** A surface from untrusted input, or the fallback. */
export function importSurface(value: unknown, fallback: ImportSurface): ImportSurface {
  return typeof value === 'string' && (IMPORT_SURFACES as readonly string[]).includes(value)
    ? (value as ImportSurface)
    : fallback
}

export type ReadEnd = { ok: true } | { ok: false; reason: ReadFailure | 'error' }

/** The outcome event for one read. */
export function importOutcome(
  surface: ImportSurface,
  end: ReadEnd
): { event_name: string; properties: { surface: ImportSurface; reason?: string } } {
  return end.ok
    ? { event_name: SERVER_ONLY_EVENTS.SITE_IMPORT_SUCCEEDED, properties: { surface } }
    : { event_name: SERVER_ONLY_EVENTS.SITE_IMPORT_FAILED, properties: { surface, reason: end.reason } }
}

/** What the fill pass found, as counts for the success event (ticket 398). Never text. */
export function fillFoundCounts(fill: SiteFill | null): Record<string, number> {
  if (!fill) return { found_services: 0, found_faqs: 0, found_fields: 0, found_ai: 0 }
  const fields = [
    fill.tagline,
    fill.foundedYear,
    fill.priceRange,
    fill.searchTitle,
    fill.searchDescription,
    fill.mainButton,
    fill.hours,
    fill.about,
  ]
  return {
    found_services: fill.services.length,
    found_faqs: fill.faqs.length,
    found_fields: fields.filter((v) => v !== null).length,
    found_ai: fill.source === 'ai' ? 1 : 0,
  }
}

/** The saved counts for `site_import_saved` (ticket 398), from the browser. Never text. */
export interface ImportSavedCounts {
  fields: number
  services: number
  faqs: number
  photos: number
  logo: number
  button: number
  /** Ticket 402: 1 when the import's category was saved. Optional for the Services card's count. */
  category?: number
  /** The meter before and after the picks, 0 to 100; null when the sheet had no meter. */
  before: number | null
  after: number | null
}
