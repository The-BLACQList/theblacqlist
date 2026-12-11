// Ticket 226. Ship-by dates count business days: Monday to Friday, in
// Eastern time. Holidays are not skipped yet (a seller gets one fewer day
// around them); noted in the 226 build notes.

const ZONE = 'America/New_York'

/** The Eastern calendar date of an instant, as YYYY-MM-DD. */
export function easternDate(at: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at)
}

/** days business days after the Eastern date of `from`, as YYYY-MM-DD. */
export function addBusinessDays(from: Date, days: number): string {
  const [y, m, d] = easternDate(from).split('-').map(Number) as [number, number, number]
  const date = new Date(Date.UTC(y, m - 1, d))
  let left = Math.max(0, Math.floor(days))
  while (left > 0) {
    date.setUTCDate(date.getUTCDate() + 1)
    const dow = date.getUTCDay()
    if (dow !== 0 && dow !== 6) left--
  }
  return date.toISOString().slice(0, 10)
}

/** "Tuesday, December 16" for a YYYY-MM-DD date. */
export function formatShipBy(date: string): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' }).format(
    new Date(Date.UTC(y, m - 1, d))
  )
}
