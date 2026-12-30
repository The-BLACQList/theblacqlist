import { localMidnight } from '@/lib/account/yourWeek'
import { legLine, type Busy, type TimedStop } from '@/lib/account/dayPlanner'
import { nameAndCity, purposeOf } from '@/lib/account/dayWords'

// Ticket 414: Add to Calendar. One event per stop of a saved day, as an .ics
// file (RFC 5545) any calendar app opens. Times are written in UTC from the
// member's zone (an event's from its own), so no time zone table is needed.
// Nothing else about the member goes in: the places, their cities and links,
// and the travel. Never a street address (ticket 503).
// Busy times go in only when Include Busy Times is ticked, and only as "Busy"
// (founder pick 3).

const PRODID = '-//The BLACQList//Plan Your Day//EN'

/** Escape a TEXT value: backslash, semicolon, comma and new lines. */
export function icsText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
}

/** Fold a content line to 75 octets, continuing with a space (RFC 5545 3.1). */
export function foldLine(line: string): string {
  const bytes = new TextEncoder().encode(line)
  if (bytes.length <= 75) return line
  const out: string[] = []
  let current = ''
  let size = 0
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length
    const limit = out.length === 0 ? 75 : 74
    if (size + n > limit) {
      out.push(current)
      current = ''
      size = 0
    }
    current += ch
    size += n
  }
  out.push(current)
  return out.join('\r\n ')
}

/** 20261226T150000Z */
function utcStamp(at: Date): string {
  return at.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}

/**
 * The day as a calendar file. `date` is YYYY-MM-DD in the member's zone `tz`;
 * `site` is the absolute origin for place links. `busy` is left out unless
 * the member asked for it.
 */
export function dayCalendar(input: {
  date: string
  tz: string
  timed: readonly TimedStop[]
  busy?: readonly Busy[]
  site: string
  now?: Date
}): string {
  const [y, m, d] = input.date.split('-').map(Number) as [number, number, number]
  const midnight = localMidnight(y, m, d, input.tz).getTime()
  const at = (minutes: number, from = midnight) => new Date(from + minutes * 60_000)
  const stamp = utcStamp(input.now ?? new Date())
  const site = input.site.replace(/\/+$/, '')

  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:${PRODID}`, 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH']
  input.timed.forEach((t, i) => {
    const url = t.place.href.startsWith('http') ? t.place.href : `${site}${t.place.href}`
    const leg = legLine(t)
    // Ticket 454: an event keeps its own clock, wherever the member is.
    const from = t.place.event?.tz ? localMidnight(y, m, d, t.place.event.tz).getTime() : midnight
    const notes = [t.hoursLine, leg ? `Getting There: ${leg}` : null, ...t.help, url]
      .filter((v): v is string => !!v)
      .join('\n')
    // Ticket 503: the name and city, or no LOCATION when the listing shows no address.
    const where = nameAndCity(t.place)
    lines.push(
      'BEGIN:VEVENT',
      `UID:${input.date}-${i + 1}-${t.place.id}@theblacqlist.com`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${utcStamp(at(t.starts, from))}`,
      `DTEND:${utcStamp(at(t.ends, from))}`,
      // "Lunch: Kiln Café" (round 4, S9): what the stop is for, then where.
      `SUMMARY:${icsText(`${purposeOf(t.place, t.starts)}: ${t.place.name}`)}`,
      ...(where ? [`LOCATION:${icsText(where)}`] : []),
      `DESCRIPTION:${icsText(notes)}`,
      `URL:${url}`,
      'END:VEVENT'
    )
  })
  ;(input.busy ?? []).forEach((b, i) => {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${input.date}-busy-${i + 1}@theblacqlist.com`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${utcStamp(at(b.starts))}`,
      `DTEND:${utcStamp(at(b.ends))}`,
      'SUMMARY:Busy',
      'TRANSP:OPAQUE',
      'END:VEVENT'
    )
  })
  lines.push('END:VCALENDAR')
  return lines.map(foldLine).join('\r\n') + '\r\n'
}
