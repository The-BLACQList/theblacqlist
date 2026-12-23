import { Calendar, CalendarPlus, MapPin, Ticket, Globe, Tag, ExternalLink } from 'lucide-react'
import { eventDateKey, formatEventDay, formatEventTime } from '@/lib/events/eventZone'
import { eventButtonLabel } from '@/lib/events/tickets'
import type { EntityPageData } from '@/types'

/** "Friday, March 5, 2027 · 7:00 PM – 10:00 PM EST", on the event's own clock. */
export function eventWhenLine(event: { starts_at: string; ends_at: string | null; timezone: string | null }): string {
  const { starts_at: start, ends_at: end, timezone: tz } = event
  const day = (iso: string) =>
    formatEventDay(iso, tz, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
  if (!end) return `${day(start)} · ${formatEventTime(start, tz, true)}`
  return eventDateKey(start, tz) === eventDateKey(end, tz)
    ? `${day(start)} · ${formatEventTime(start, tz)} – ${formatEventTime(end, tz, true)}`
    : `${day(start)}, ${formatEventTime(start, tz)} → ${day(end)}, ${formatEventTime(end, tz, true)}`
}

export function EntityEventDetails({ entity }: { entity: EntityPageData }) {
  const event = entity.event
  if (!event) return null

  const locationParts = event.is_online
    ? null
    : [event.venue_name, event.venue_address, [event.city_name, event.state_abbr].filter(Boolean).join(', ')]
        .filter(Boolean)
        .join(' · ')

  const ctaUrl = event.ticket_url || event.cta_url
  const ctaLabel = eventButtonLabel(event.cta_type)

  return (
    <section aria-labelledby="event-details-heading" className="bg-white py-12 md:py-16">
      <div className="max-w-7xl mx-auto w-full px-4 md:px-6 lg:px-8">
        <h2 id="event-details-heading" className="sr-only">
          Event Details
        </h2>

        <div className="md:max-w-3xl space-y-6">
          {/* Key facts */}
          <dl className="grid grid-cols-1 gap-4">
            <div className="flex items-start gap-3">
              <Calendar className="size-5 text-amber shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <dt className="font-subhead text-xs font-semibold uppercase tracking-wide text-charcoal-soft">
                  When
                </dt>
                <dd className="font-body text-base text-brand-black">{eventWhenLine(event)}</dd>
              </div>
            </div>

            <div className="flex items-start gap-3">
              {event.is_online ? (
                <Globe className="size-5 text-amber shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <MapPin className="size-5 text-amber shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <div>
                <dt className="font-subhead text-xs font-semibold uppercase tracking-wide text-charcoal-soft">
                  Where
                </dt>
                <dd className="font-body text-base text-brand-black">
                  {event.is_online ? 'Online Event' : (locationParts || 'Location to be announced')}
                </dd>
              </div>
            </div>

            {event.price_text && (
              <div className="flex items-start gap-3">
                <Tag className="size-5 text-amber shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <dt className="font-subhead text-xs font-semibold uppercase tracking-wide text-charcoal-soft">
                    Price
                  </dt>
                  <dd className="font-body text-base text-brand-black">{event.price_text}</dd>
                </div>
              </div>
            )}
          </dl>

          <div className="flex flex-wrap items-center gap-3">
            {event.tickets_sold_out ? (
              <span className="inline-flex items-center gap-2 h-12 px-6 rounded-full border border-charcoal/20 bg-charcoal/5 text-brand-black font-subhead text-sm font-bold">
                <Ticket className="size-4" aria-hidden="true" />
                Sold Out
              </span>
            ) : ctaUrl ? (
              <a
                href={ctaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 h-12 px-6 rounded-full bg-amber-gold text-brand-black font-subhead text-sm font-bold hover:bg-amber-gold/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold/50 transition-colors"
              >
                <Ticket className="size-4" aria-hidden="true" />
                {ctaLabel}
                <ExternalLink className="size-3.5" aria-hidden="true" />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            ) : null}
            <a
              href={`/api/events/${entity.id}/calendar`}
              className="inline-flex items-center gap-2 h-12 px-5 rounded-full border border-charcoal/20 text-brand-black font-subhead text-sm font-semibold hover:border-amber-gold hover:bg-amber-50/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold/50 transition-colors"
            >
              <CalendarPlus className="size-4 text-amber" aria-hidden="true" />
              Add to Calendar
            </a>
          </div>

          {event.ticket_notes && (
            <p className="font-body text-sm leading-relaxed text-charcoal whitespace-pre-line">
              {event.ticket_notes}
            </p>
          )}

          {event.organizer && (
            <p className="font-body text-sm text-charcoal-soft">
              Hosted by{' '}
              <a
                href={event.organizer.url}
                className="font-semibold text-brand-black underline decoration-amber-gold/60 underline-offset-2 hover:decoration-amber-gold"
              >
                {event.organizer.name}
              </a>
            </p>
          )}

          {event.description && (
            <div className="pt-2 border-t border-charcoal/10">
              <h3 className="font-headline text-lg text-brand-black mt-5 mb-2">About This Event</h3>
              <p className="font-body text-sm leading-relaxed text-charcoal whitespace-pre-line">
                {event.description}
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
