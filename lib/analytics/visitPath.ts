// Ticket 373: the page part of a page_visit event.
//
// Privacy review: docs/blacqlist/compliance/visit-id-review.md
//
// Only the path is kept: never the query string (search words, tokens) or the
// hash. Pages that belong to one person (their account, dashboard, messages,
// admin, sign-in links) are cut to their first part, so a row can say "a
// dashboard page" but not which page or whose. Pure, so the browser beacon and
// the route both use it and tests pin it down.

/** First parts of private areas. Everything under them becomes just the area. */
const PRIVATE_AREAS = new Set(['account', 'dashboard', 'messages', 'admin', 'auth', 'api'])

/** Private pages under a public area: their own draft's id is cut off. */
const PRIVATE_PREFIXES = ['/add-business/finish']

const MAX_PATH = 200

export function visitPath(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  let path = raw.split(/[?#]/, 1)[0] ?? ''
  if (!path.startsWith('/') || path.startsWith('//')) return null
  path = path.replace(/\/{2,}/g, '/')
  if (path.length > 1) path = path.replace(/\/$/, '')
  const first = path.split('/')[1] ?? ''
  if (PRIVATE_AREAS.has(first)) return `/${first}`
  const prefix = PRIVATE_PREFIXES.find((p) => path === p || path.startsWith(`${p}/`))
  if (prefix) return prefix
  // Email-like or phone-like text never belongs in a public path.
  if (/@|%40/.test(path) || /\d{7,}/.test(path.replace(/[-.\s()]/g, ''))) return null
  return path.slice(0, MAX_PATH)
}

/** The tab's visit id from lib/analytics/client.ts is a crypto.randomUUID(). */
export function isVisitId(raw: unknown): raw is string {
  return typeof raw === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw)
}
