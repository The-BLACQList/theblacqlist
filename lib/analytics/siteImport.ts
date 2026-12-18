/**
 * Website import, from the browser (ticket 390): the screen or card was shown,
 * the owner started a read, or skipped. Outcomes are written by the read
 * actions (lib/import/importEvents.ts). Never the address typed.
 *
 * Client-safe and pure apart from `track()`.
 */

import { track } from '@/lib/analytics/client'
import { ANALYTICS_EVENTS } from '@/lib/analytics/constants'
import type { ImportSavedCounts, ImportSurface } from '@/lib/import/importEvents'

export type ImportStep = 'shown' | 'started' | 'skipped'
/** What the owner saw or used (ticket 392): the slim bar, the Fill card, or the claim email's link. */
export type ImportTrigger = 'bar' | 'card' | 'link'

const EVENT_BY_STEP = {
  shown: ANALYTICS_EVENTS.SITE_IMPORT_SHOWN,
  started: ANALYTICS_EVENTS.SITE_IMPORT_STARTED,
  skipped: ANALYTICS_EVENTS.SITE_IMPORT_SKIPPED,
} as const satisfies Record<ImportStep, string>

export function trackSiteImport(
  step: ImportStep,
  surface: ImportSurface,
  listingId?: string | null,
  trigger?: ImportTrigger
): void {
  track({
    event_name: EVENT_BY_STEP[step],
    ...(listingId ? { entity_type: 'listing', entity_id: listingId } : {}),
    properties: trigger ? { surface, trigger } : { surface },
  })
}

/** Ticket 398: what one review brought in, as counts. */
export function trackImportSaved(surface: ImportSurface, listingId: string, counts: ImportSavedCounts): void {
  track({
    event_name: ANALYTICS_EVENTS.SITE_IMPORT_SAVED,
    entity_type: 'listing',
    entity_id: listingId,
    properties: { surface, ...counts },
  })
}
