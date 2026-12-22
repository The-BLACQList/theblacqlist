// =============================================================================
// An event's tickets and booking (ticket 453)
// =============================================================================
// One list of button types for the two forms that set it and the public page
// that shows it, so a choice can never save as one thing and read as another.
// =============================================================================

/** What an owner can pick, in the order the menu shows it. */
export const EVENT_BUTTONS = [
  { value: 'get-tickets', label: 'Get Tickets' },
  { value: 'rsvp', label: 'RSVP' },
  { value: 'register', label: 'Register' },
  { value: 'book', label: 'Book Now' },
  { value: 'learn-more', label: 'Learn More' },
] as const

export type EventButton = (typeof EVENT_BUTTONS)[number]['value']

export const DEFAULT_EVENT_BUTTON: EventButton = 'get-tickets'

/** Older values the column still allows. Shown correctly, never offered. */
const RETIRED_LABELS: Record<string, string> = { visit: 'Visit', contact: 'Contact' }

export const TICKET_NOTES_MAX = 300
export const PRICE_TEXT_MAX = 80
export const TICKET_LINK_ERROR = 'Ticket link must start with https://'

export function isEventButton(value: unknown): value is EventButton {
  return EVENT_BUTTONS.some((b) => b.value === value)
}

export function eventButtonLabel(value: string | null | undefined): string {
  const known = EVENT_BUTTONS.find((b) => b.value === value)
  return known?.label ?? RETIRED_LABELS[value ?? ''] ?? 'Get Tickets'
}

export function isWebLink(url: string): boolean {
  if (!/^https?:\/\//i.test(url)) return false
  try {
    return new URL(url).hostname.includes('.')
  } catch {
    return false
  }
}

export type EventTickets = {
  cta_type: string
  ticket_url: string | null
  price_text: string | null
  tickets_sold_out: boolean
  ticket_notes: string | null
}

export type ReadTickets =
  | { ok: true; value: EventTickets }
  | { ok: false; error: string; field: 'cta_type' | 'ticket_url' | 'price_text' | 'ticket_notes' }

const text = (data: FormData, key: string) => data.get(key)?.toString().trim() || null

/**
 * Reads and checks the ticket fields of either form. `retired` is the button the
 * event already has: an old value that is no longer offered may be kept.
 */
export function readEventTickets(data: FormData, retired?: string | null): ReadTickets {
  const button = text(data, 'cta_type') ?? DEFAULT_EVENT_BUTTON
  if (!isEventButton(button) && !(retired && button === retired)) {
    return { ok: false, error: 'Choose what the button says.', field: 'cta_type' }
  }
  const ticketUrl = text(data, 'ticket_url')
  if (ticketUrl && !isWebLink(ticketUrl)) {
    return { ok: false, error: TICKET_LINK_ERROR, field: 'ticket_url' }
  }
  const priceText = text(data, 'price_text')
  if (priceText && priceText.length > PRICE_TEXT_MAX) {
    return { ok: false, error: `Keep the price to ${PRICE_TEXT_MAX} characters.`, field: 'price_text' }
  }
  // Browsers send line breaks as two characters but count them as one, so a
  // note the box allowed could otherwise be refused here.
  const notes = text(data, 'ticket_notes')?.replace(/\r\n/g, '\n') ?? null
  if (notes && notes.length > TICKET_NOTES_MAX) {
    return { ok: false, error: `Keep the note to ${TICKET_NOTES_MAX} characters.`, field: 'ticket_notes' }
  }
  return {
    ok: true,
    value: {
      cta_type: button,
      ticket_url: ticketUrl,
      price_text: priceText,
      tickets_sold_out: data.get('tickets_sold_out') === 'true',
      ticket_notes: notes,
    },
  }
}
