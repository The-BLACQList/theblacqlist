import { localMidnight } from '@/lib/account/yourWeek'
import { travelLabel, type TimedStop } from '@/lib/account/saturdayPlanner'

// Ticket 414: Add to Calendar. One event per stop of a saved Saturday, as an
// .ics file (RFC 5545) any calendar app opens. Times are written in UTC from
// the member's zone, so no time zone table is needed. Nothing else about the
// member goes in: the places, their addresses and links, and the travel.

const PRODID = '-//The BLACQList//Plan Your Saturday//EN'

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

function addressOf(t: TimedStop): string {
  const p = t.place
  const stateZip = [p.state?.trim(), p.zip?.trim()].filter(Boolean).join(' ')
  return [p.street?.trim(), p.city?.trim(), stateZip].filter(Boolean).join(', ')
}

/**
 * The day as a calendar file. `saturday` is YYYY-MM-DD in the member's zone
 * `tz`; `site` is the absolute origin for place links.
 */
export function saturdayCalendar(input: {
  saturday: string
  tz: string
  timed: readonly TimedStop[]
  site: string
  now?: Date
}): string {
  const [y, m, d] = input.saturday.split('-').map(Number) as [number, number, number]
  const midnight = localMidnight(y, m, d, input.tz).getTime()
  const at = (minutes: number) => new Date(midnight + minutes * 60_000)
  const stamp = utcStamp(input.now ?? new Date())
  const site = input.site.replace(/\/+$/, '')

  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:${PRODID}`, 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH']
  input.timed.forEach((t, i) => {
    const url = t.place.href.startsWith('http') ? t.place.href : `${site}${t.place.href}`
    const notes = [t.hoursLine, t.travel ? `Getting There: ${travelLabel(t.travel)}` : null, ...t.help, url]
      .filter((v): v is string => !!v)
      .join('\n')
    const where = addressOf(t)
    lines.push(
      'BEGIN:VEVENT',
      `UID:${input.saturday}-${i + 1}-${t.place.id}@theblacqlist.com`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${utcStamp(at(t.starts))}`,
      `DTEND:${utcStamp(at(t.ends))}`,
      `SUMMARY:${icsText(t.place.name)}`,
      ...(where ? [`LOCATION:${icsText(where)}`] : []),
      `DESCRIPTION:${icsText(notes)}`,
      `URL:${url}`,
      'END:VEVENT'
    )
  })
  lines.push('END:VCALENDAR')
  return lines.map(foldLine).join('\r\n') + '\r\n'
}
