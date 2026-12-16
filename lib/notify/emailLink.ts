// Ticket 369 (habit plan B6): where /api/email/go may send someone. Kept out
// of the route file, which may only export handlers and route config.

/** A path on this site: one leading slash, no scheme, no backslash, no spaces. */
export function safePath(raw: string | null): string | null {
  if (!raw || raw.length > 512) return null
  if (!raw.startsWith('/') || raw.startsWith('//') || /[\\\s]/.test(raw)) return null
  return raw
}
