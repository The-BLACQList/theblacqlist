import { SERVER_ONLY_EVENTS } from '@/lib/analytics/constants'
import type { ReadFailure } from '@/lib/import/siteImportCore'

// =============================================================================
// Website import events (ticket 390)
// =============================================================================
// Where the import was used and how the read ended. Pure, so client and server
// share one list. Never the address or its host.
// =============================================================================

export const IMPORT_SURFACES = ['step0', 'edit', 'finish'] as const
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
