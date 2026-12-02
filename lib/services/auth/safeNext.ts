/**
 * Ticket 305: where a `next` (or any user-supplied "go here after") may send
 * someone. Only a path on this site counts.
 *
 * The old checks were `startsWith('/') && !startsWith('//')`. Browsers read a
 * backslash as a slash, so `/\example.com` (or `/%5Cexample.com` once the query
 * is decoded) passed that check and the browser went to `//example.com`, a
 * different site. Measured on staging 2026-12-02: signing in from
 * `/sign-in?next=/%5Cexample.invalid` landed on `http://example.invalid/`.
 *
 * Pure and dependency-free, so client components (onboarding) can use it too.
 */

// Never a real host. If parsing against it ends anywhere else, `raw` named
// its own host or scheme.
const DUMMY_ORIGIN = 'https://x.invalid'

// Every percent-decoding of `raw` (up to a few layers) gets the same checks,
// so double-encoded tricks like `%252F%252F` can't slip a `//` through a
// later decode.
const MAX_DECODE_LAYERS = 3

const CONTROL_CHARS = /[\u0000-\u001F\u007F]/

// Byte-wise, so it never throws on a stray `%` (`/search?q=50%25off` decodes
// to `/search?q=50%off`, which decodeURIComponent rejects). Only ASCII matters
// to the checks: `/`, `\` and control characters are all single bytes.
function percentDecode(value: string): string {
  return value.replace(/%([0-9a-fA-F]{2})/g, (_, hex: string) =>
    String.fromCharCode(parseInt(hex, 16))
  )
}

function isSafeLayer(value: string): boolean {
  if (!value.startsWith('/')) return false
  if (value.startsWith('//')) return false
  if (value.includes('\\')) return false
  if (CONTROL_CHARS.test(value)) return false
  return true
}

/**
 * The same-site path `raw` names (`pathname + search + hash`), or null when
 * `raw` is missing, empty, or could leave this site.
 */
export function safeNextOrNull(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string' || raw.length === 0) return null

  let layer = raw
  let settled = false
  for (let i = 0; i <= MAX_DECODE_LAYERS; i++) {
    if (!isSafeLayer(layer)) return null
    const decoded = percentDecode(layer)
    if (decoded === layer) {
      settled = true
      break
    }
    layer = decoded
  }
  // Still decoding after that many layers: nobody links like that.
  if (!settled) return null

  let url: URL
  try {
    url = new URL(raw, DUMMY_ORIGIN)
  } catch {
    return null
  }
  if (url.origin !== DUMMY_ORIGIN) return null

  return `${url.pathname}${url.search}${url.hash}`
}

/**
 * The same-site path `raw` names, or `fallback`. Use it everywhere a
 * user-supplied `next` decides where a redirect goes.
 */
export function safeNext(raw: string | null | undefined, fallback: string): string {
  return safeNextOrNull(raw) ?? fallback
}
