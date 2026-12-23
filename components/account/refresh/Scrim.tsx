import { SCRIM } from '@/components/account/refresh/look'

/**
 * Ticket 408, Y01: the scrim that goes between a photo and the words on it.
 * Decoration only. Never gold words over a photo.
 *
 * -z-10 puts it over the photo (also -z-10, earlier in the markup) and under
 * the words. Without it the shade paints over words that are not positioned.
 * The card around it must be `isolate`.
 */
export function Scrim() {
  return <div aria-hidden="true" className={`pointer-events-none absolute inset-0 -z-10 ${SCRIM}`} />
}
