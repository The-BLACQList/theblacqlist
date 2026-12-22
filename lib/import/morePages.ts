import { parse } from 'node-html-parser'

import { MAX_MERGED_PHOTO_CANDIDATES } from '@/lib/import/limits'
import type { PhotoCandidate, SiteFindings } from '@/lib/import/read-site'

// =============================================================================
// Ticket 396: the import reads more than the home page
// =============================================================================
// Small sites keep their services, menu, hours and FAQs on other pages. After
// the page the owner pasted, we follow up to MAX_MORE_PAGES links on the same
// site whose address or text says what they hold, read each with readSite(),
// and merge: the pasted page wins, the others fill what it lacks. Pure: the
// fetching (robots, time budget) is in siteImportCore.ts.
// =============================================================================

export const MAX_MORE_PAGES = 4

/** Combined visible text across pages, labelled by page, for the AI fill (397). */
export const MAX_MERGED_SITE_TEXT = 12_000

// Best first: what fills the most of a page.
const PAGE_KINDS: readonly { kind: string; match: RegExp }[] = [
  { kind: 'services', match: /\b(services?|treatments?|offerings?|what[- ]we[- ]do|classes|packages)\b/i },
  { kind: 'menu', match: /\b(menus?|food|drinks)\b/i },
  { kind: 'pricing', match: /\b(pricing|prices|rates)\b/i },
  // Ticket 402: what a store sells says what it is.
  { kind: 'shop', match: /\b(shop|store|products?|collections?|catalog)\b/i },
  { kind: 'about', match: /\b(about|our[- ]story|who[- ]we[- ]are|meet[- ]the)\b/i },
  { kind: 'hours', match: /\b(hours|visit|location|locations|find[- ]us)\b/i },
  { kind: 'contact', match: /\b(contact)\b/i },
  { kind: 'faq', match: /\b(faqs?|questions)\b/i },
  { kind: 'book', match: /\b(book|booking|appointments?|reserve|reservations)\b/i },
]

const NOT_A_PAGE = /\.(pdf|jpe?g|png|gif|webp|svg|zip|mp4|mov|docx?|xlsx?)$/i
const NEVER = /\b(cart|checkout|login|log-in|signin|sign-in|account|privacy|terms|cookie|wp-admin|feed)\b/i

function bareHost(host: string): string {
  return host.toLowerCase().replace(/^www\./, '')
}

export interface MorePage {
  url: string
  kind: string
}

/**
 * Up to `max` links on the same site worth reading, best first, one per kind.
 * Reads every link, nav and footer included (that is where they live).
 */
export function pickMorePages(html: string, pageUrl: string, max = MAX_MORE_PAGES): MorePage[] {
  let page: URL
  try {
    page = new URL(pageUrl)
  } catch {
    return []
  }
  const host = bareHost(page.hostname)
  const seenPaths = new Set<string>([page.pathname.replace(/\/+$/, '') || '/'])
  const byKind = new Map<string, MorePage>()

  for (const a of parse(html).querySelectorAll('a[href]')) {
    const href = a.getAttribute('href')?.trim() ?? ''
    if (!href || href.startsWith('#') || /^(mailto|tel|javascript):/i.test(href)) continue
    let url: URL
    try {
      url = new URL(href, page)
    } catch {
      continue
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') continue
    if (bareHost(url.hostname) !== host) continue
    const path = url.pathname.replace(/\/+$/, '') || '/'
    if (path === '/' || seenPaths.has(path) || NOT_A_PAGE.test(path) || NEVER.test(path)) continue

    const said = `${decodeURIComponent(path).replace(/[-_/]+/g, ' ')} ${a.text.replace(/\s+/g, ' ')}`
    const found = PAGE_KINDS.find((k) => k.match.test(said))
    if (!found || byKind.has(found.kind)) continue
    seenPaths.add(path)
    url.hash = ''
    // Same protocol as the page we were given.
    url.protocol = page.protocol
    byKind.set(found.kind, { url: url.toString(), kind: found.kind })
  }

  return PAGE_KINDS.map((k) => byKind.get(k.kind))
    .filter((p): p is MorePage => p !== undefined)
    .slice(0, max)
}

function photoKey(url: string): string {
  try {
    const u = new URL(url)
    return `${bareHost(u.hostname)}${u.pathname}`
  } catch {
    return url
  }
}

function labelledText(label: string, text: string | null): string | null {
  return text ? `## ${label}\n${text}` : null
}

/**
 * The pasted page's findings, with what the other pages add. The pasted page
 * wins every single-value field; lists (phones, emails, photos) gain the rest,
 * pasted page first; socials gain networks it didn't link.
 */
export function mergeFindings(home: SiteFindings, more: readonly { kind: string; findings: SiteFindings }[]): SiteFindings {
  if (more.length === 0) return home
  const out: SiteFindings = {
    ...home,
    phones: [...home.phones],
    emails: [...home.emails],
    socials: { ...home.socials },
    photos: [...home.photos],
  }

  const photoKeys = new Set(out.photos.map((p) => photoKey(p.url)))
  const texts = [labelledText('Home', home.siteText)]

  for (const { kind, findings: f } of more) {
    out.name ??= f.name
    out.about ??= f.about
    out.address ??= f.address
    out.hours ??= f.hours
    out.suggestedLogo ??= f.suggestedLogo
    out.suggestedCover ??= f.suggestedCover
    out.schemaType ??= f.schemaType ?? null
    for (const p of f.phones) if (!out.phones.includes(p)) out.phones.push(p)
    for (const e of f.emails) if (!out.emails.includes(e)) out.emails.push(e)
    for (const [key, value] of Object.entries(f.socials) as [keyof SiteFindings['socials'], string][]) {
      if (value && !out.socials[key]) out.socials[key] = value
    }
    for (const photo of f.photos) {
      if (out.photos.length >= MAX_MERGED_PHOTO_CANDIDATES) break
      const key = photoKey(photo.url)
      if (photoKeys.has(key)) continue
      photoKeys.add(key)
      out.photos.push({ ...photo } satisfies PhotoCandidate)
    }
    texts.push(labelledText(kind.charAt(0).toUpperCase() + kind.slice(1), f.siteText))
  }

  const joined = texts.filter((t): t is string => t !== null).join('\n\n')
  out.siteText = joined ? joined.slice(0, MAX_MERGED_SITE_TEXT) : null
  return out
}
