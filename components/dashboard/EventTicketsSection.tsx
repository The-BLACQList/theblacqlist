'use client'

import { useActionState, useState } from 'react'
import { AlertCircle, CheckCircle, Loader2 } from 'lucide-react'
import { submitKeeping } from '@/components/signed-in/kit/submitKeeping'
import { updateEventTicketsAction } from '@/lib/actions/dashboard/updateEventTickets'
import {
  DEFAULT_EVENT_BUTTON,
  EVENT_BUTTONS,
  PRICE_TEXT_MAX,
  TICKET_NOTES_MAX,
  eventButtonLabel,
  isEventButton,
  type EventTickets,
} from '@/lib/events/tickets'

interface Props {
  listingId: string
  tickets: EventTickets | null
}

const inputCls =
  'w-full px-3 py-2 rounded-lg border border-charcoal/20 font-body text-sm text-brand-black placeholder:text-charcoal-faint focus:outline-none focus:ring-2 focus:ring-amber-gold/40 look-new:min-h-11'
const labelCls = 'block font-subhead text-xs font-semibold text-charcoal-soft mb-1'
const optional = <span className="font-normal text-charcoal-soft">(optional)</span>

/** The event editor's Tickets & Booking section (ticket 453). */
export function EventTicketsSection({ listingId, tickets }: Props) {
  const [state, formAction, isPending] = useActionState(updateEventTicketsAction, null)
  // In state so the line under the form says what the page will show.
  const [button, setButton] = useState(tickets?.cta_type ?? DEFAULT_EVENT_BUTTON)
  const [link, setLink] = useState(tickets?.ticket_url ?? '')
  const [price, setPrice] = useState(tickets?.price_text ?? '')
  const [notes, setNotes] = useState(tickets?.ticket_notes ?? '')
  const [soldOut, setSoldOut] = useState(tickets?.tickets_sold_out ?? false)

  const errorFor = (field: string) =>
    state && 'error' in state && state.field === field ? state.error : null
  const describe = (field: string, hint?: string) =>
    [errorFor(field) ? `et-${field}-error` : null, hint].filter(Boolean).join(' ') || undefined
  const fieldError = (field: string) =>
    errorFor(field) && (
      <p id={`et-${field}-error`} role="alert" className="font-body text-xs text-red-600 mt-0.5">
        {errorFor(field)}
      </p>
    )

  const label = eventButtonLabel(button)
  const shows = soldOut
    ? 'Your page shows “Sold Out” in place of the button.'
    : link.trim()
      ? `Your page shows a “${label}” button that opens this link.`
      : 'Add a link to show a button on your page.'

  return (
    <div id="tickets" className="scroll-mt-24 rounded-xl border border-charcoal/10 bg-white">
      <div className="px-5 py-4 border-b border-charcoal/8">
        <h2 className="font-headline text-base text-brand-black">Tickets &amp; Booking</h2>
        <p className="font-body text-xs text-charcoal-soft mt-0.5">
          Where people buy, book or RSVP. The sale happens on the site you link to.
        </p>
      </div>

      <form onSubmit={submitKeeping(formAction)} className="px-5 py-4 space-y-4">
        <input type="hidden" name="listing_id" value={listingId} />

        <div>
          <label htmlFor="et-link" className={labelCls}>
            Ticket or Booking Link {optional}
          </label>
          <input
            id="et-link"
            name="ticket_url"
            type="url"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            aria-invalid={errorFor('ticket_url') ? true : undefined}
            aria-describedby={describe('ticket_url')}
            className={inputCls}
            placeholder="https://…"
          />
          {fieldError('ticket_url')}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="et-button" className={labelCls}>
              Button Says
            </label>
            <select
              id="et-button"
              name="cta_type"
              value={button}
              onChange={(e) => setButton(e.target.value)}
              aria-invalid={errorFor('cta_type') ? true : undefined}
              aria-describedby={describe('cta_type')}
              className={`${inputCls} cursor-pointer bg-white`}
            >
              {!isEventButton(button) && <option value={button}>{label}</option>}
              {EVENT_BUTTONS.map((b) => (
                <option key={b.value} value={b.value}>
                  {b.label}
                </option>
              ))}
            </select>
            {fieldError('cta_type')}
          </div>
          <div>
            <label htmlFor="et-price" className={labelCls}>
              Price {optional}
            </label>
            <input
              id="et-price"
              name="price_text"
              type="text"
              maxLength={PRICE_TEXT_MAX}
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              aria-invalid={errorFor('price_text') ? true : undefined}
              aria-describedby={describe('price_text')}
              className={inputCls}
              placeholder="Free · $20 · $10–$50"
            />
            {fieldError('price_text')}
          </div>
        </div>

        <div>
          <label htmlFor="et-notes" className={labelCls}>
            Ticket Notes {optional}
          </label>
          <textarea
            id="et-notes"
            name="ticket_notes"
            rows={3}
            maxLength={TICKET_NOTES_MAX}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            aria-invalid={errorFor('ticket_notes') ? true : undefined}
            aria-describedby={describe('ticket_notes', 'et-notes-count')}
            className={`${inputCls} resize-y`}
            placeholder="Doors at 6. Ages 21 and up. No refunds after Friday."
          />
          <p id="et-notes-count" className="font-body text-xs text-charcoal-soft mt-0.5">
            {notes.length} of {TICKET_NOTES_MAX} characters
          </p>
          {fieldError('ticket_notes')}
        </div>

        <label className="flex items-center gap-2.5 cursor-pointer look-new:min-h-11">
          <input
            type="checkbox"
            name="tickets_sold_out"
            value="true"
            checked={soldOut}
            onChange={(e) => setSoldOut(e.target.checked)}
            className="h-4 w-4 rounded border-charcoal/30 accent-brand-black"
          />
          <span className="font-body text-sm text-brand-black">Tickets are sold out</span>
        </label>

        <p className="font-body text-xs text-charcoal-soft" data-ticket-preview="">
          {shows}
        </p>

        {state && 'error' in state && !state.field && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-lg bg-red-50 border border-red-200 px-3 py-2"
          >
            <AlertCircle className="size-4 text-red-500 shrink-0" aria-hidden="true" />
            <p className="font-body text-sm text-red-700">{state.error}</p>
          </div>
        )}
        {state && 'success' in state && (
          <div role="status" className="flex items-center gap-2 text-success">
            <CheckCircle className="size-4 shrink-0" aria-hidden="true" />
            <p className="font-body text-sm">Saved.</p>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex items-center gap-2 h-9 px-5 rounded-lg bg-amber-gold text-brand-black font-subhead font-bold text-sm hover:bg-light-gold disabled:opacity-50 disabled:cursor-not-allowed transition-colors look-new:bg-ground look-new:text-white look-new:hover:bg-ink look-new:h-11"
          >
            {isPending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            {isPending ? 'Saving…' : 'Save Tickets'}
          </button>
        </div>
      </form>
    </div>
  )
}
