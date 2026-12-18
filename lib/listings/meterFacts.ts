import type { PlaceAndButtons } from '@/lib/ai/checklist'
import type { FinishData } from '@/lib/listings/finishData'
import { shownExtraButtons } from '@/lib/listings/pageButtons'

// =============================================================================
// Ticket 403: what the strength meter needs to score A Second Button and Where
// to Find Us. Pure and client-safe; the editor and the owner Cue both call it,
// so their missing lists agree.
// =============================================================================

export function placeAndButtons(
  data: Pick<FinishData, 'locationType' | 'serviceArea' | 'onMap' | 'buttons' | 'tier'>,
  /** The How Customers Find You card is on screen (edit mode, FEATURE_ORDER_WHERE_SOLD). */
  locationCardShown: boolean
): PlaceAndButtons {
  return {
    locationType: data.locationType,
    onMap: data.onMap,
    serviceArea: !!data.serviceArea,
    extraButtons: shownExtraButtons(data.buttons, data.tier).shown.length,
    locationCardShown,
  }
}
