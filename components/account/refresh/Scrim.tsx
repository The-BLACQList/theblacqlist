import { SCRIM } from '@/components/account/refresh/look'

/**
 * Ticket 408, Y01: the scrim that goes between a photo and the words on it.
 * Decoration only. Never gold words over a photo.
 */
export function Scrim() {
  return <div aria-hidden="true" className={`pointer-events-none absolute inset-0 ${SCRIM}`} />
}
