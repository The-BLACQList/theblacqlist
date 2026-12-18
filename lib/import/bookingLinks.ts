import { parse } from 'node-html-parser'

// =============================================================================
// Ticket 397: the main button from the owner's own booking or ordering link
// =============================================================================
// Rules, not AI: a link or embed on the owner's site that goes to a booking or
// ordering service becomes the page's main button, with that exact address.
// Pure: HTML in, one button out.
// =============================================================================

export type FoundButtonType = 'book' | 'order' | 'shop'

export interface FoundButton {
  type: FoundButtonType
  url: string
  /** The service's host, for the review row ("From calendly.com"). */
  host: string
}

// Host (bare, or a parent domain) → button. Path rules narrow a host that also
// serves other things (squareup.com is payments and appointments).
const SERVICES: readonly { host: string; type: FoundButtonType; path?: RegExp }[] = [
  { host: 'calendly.com', type: 'book' },
  { host: 'acuityscheduling.com', type: 'book' },
  { host: 'as.me', type: 'book' },
  { host: 'vagaro.com', type: 'book' },
  { host: 'booksy.com', type: 'book' },
  { host: 'styleseat.com', type: 'book' },
  { host: 'glossgenius.com', type: 'book' },
  { host: 'book.squareup.com', type: 'book' },
  { host: 'squareup.com', type: 'book', path: /^\/appointments\b/ },
  { host: 'opentable.com', type: 'book' },
  { host: 'resy.com', type: 'book' },
  { host: 'toasttab.com', type: 'order' },
  { host: 'myshopify.com', type: 'shop' },
]

function bareHost(host: string): string {
  return host.toLowerCase().replace(/^www\./, '')
}

function serviceFor(url: URL): FoundButtonType | null {
  const host = bareHost(url.hostname)
  for (const s of SERVICES) {
    if (host !== s.host && !host.endsWith(`.${s.host}`)) continue
    if (s.path && !s.path.test(url.pathname)) continue
    // A service's own home page is not the owner's booking page.
    if (url.pathname === '/' && !host.endsWith(`.${s.host}`)) continue
    return s.type
  }
  return null
}

/**
 * The first booking, ordering or shop link on the page, in page order (links,
 * then embeds). A Shopify store with no such link gets "Shop Now" to its own
 * home page. Null when there is none.
 */
export function bookingButtonFrom(html: string, pageUrl: string): FoundButton | null {
  let page: URL
  try {
    page = new URL(pageUrl)
  } catch {
    return null
  }
  const root = parse(html)
  const sources = [
    ...root.querySelectorAll('a[href]').map((a) => a.getAttribute('href')),
    ...root.querySelectorAll('iframe[src]').map((f) => f.getAttribute('src')),
    ...root.querySelectorAll('[data-url]').map((el) => el.getAttribute('data-url')),
  ]
  for (const raw of sources) {
    if (!raw) continue
    let url: URL
    try {
      url = new URL(raw.trim(), page)
    } catch {
      continue
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') continue
    const type = serviceFor(url)
    if (!type) continue
    url.protocol = 'https:'
    url.hash = ''
    return { type, url: url.toString(), host: bareHost(url.hostname) }
  }
  if (/cdn\.shopify\.com|Shopify\.theme/.test(html)) {
    return { type: 'shop', url: `${page.origin}/`, host: bareHost(page.hostname) }
  }
  return null
}
