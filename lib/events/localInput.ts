/**
 * A saved time as a `datetime-local` value, read with the server's clock.
 *
 * Call it on the server only. The forms send a time with no zone and the server
 * reads it with its own clock, so the same clock has to turn it back. Done in
 * the browser, a 7:00 PM event opened in Atlanta showed 2:00 PM and saved that
 * way (ticket 453).
 */
export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
