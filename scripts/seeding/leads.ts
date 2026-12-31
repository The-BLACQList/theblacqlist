/**
 * National seeding (ticket 507): turn government lists into one shape, place
 * them, and find the ones we already have. Pure, so it can be tested offline.
 *
 * Owner and contact names stop here: a Lead has no field for them, and neither
 * does it carry the street address a government list gives, which for a small
 * firm is often someone's home.
 */

import { nameKey } from '../../lib/admin/pageMarks'
import { SEED_CITIES } from '../data/cities'

export interface Lead {
  source: string
  record_id: string
  name: string
  /** The registered name, when the business goes by another. */
  legal_name: string | null
  town: string
  state: string
  zip: string | null
  website: string | null
  /** Digits only. For matching, never for the Page. */
  phone_key: string | null
  naics: string | null
  /** The industry's own name. Never the firm's own description, which isn't ours to copy. */
  line_of_work: string | null
  /** YYYY-MM-DD, or null when the list gives none. */
  certified_until: string | null
}

type Raw = Record<string, string | undefined>

export interface Source {
  key: string
  label: string
  /** Where a person can read the list. */
  page: string
  api: string
  where: string
  toLead: (row: Raw) => Omit<Lead, 'source'>
}

export function phoneKey(value: string | null | undefined): string | null {
  const d = (value ?? '').replace(/\D/g, '').replace(/^1(?=\d{10})/, '')
  return d.length >= 10 ? d.slice(0, 10) : null
}

/** "10/31/2030;10/31/2030" is one date per certificate. The earliest is the safe one. */
export function certifiedUntil(value: string | undefined): string | null {
  const dates = (value ?? '')
    .split(';')
    .map((part) => {
      const us = part.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/)
      if (us) return `${us[3]}-${us[1]!.padStart(2, '0')}-${us[2]!.padStart(2, '0')}`
      return part.trim().match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? null
    })
    .filter((d): d is string => d !== null)
    .sort()
  return dates[0] ?? null
}

/** A usable http(s) address, or null. Social profiles aren't the business's own site. */
export function ownWebsite(value: string | undefined): string | null {
  const v = (value ?? '').trim().replace(/^https?:\/\/(?=https?:)/i, '')
  if (!v || /[\s@]/.test(v)) return null
  let url: URL
  try {
    url = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`)
  } catch {
    return null
  }
  if (!/^https?:$/.test(url.protocol) || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname)) return null
  if (url.username || url.port) return null
  if (SOCIAL.test(url.hostname)) return null
  return url.toString()
}
const SOCIAL =
  /(^|\.)(facebook|instagram|linkedin|twitter|x|tiktok|youtube|yelp|linktr|google|etsy|amazon)\.(com|ee)$/i

/** "https://www.Example.com/shop" and "example.com" are the same site. */
export function siteKey(value: string | null | undefined): string | null {
  const url = ownWebsite(value ?? undefined)
  return url ? new URL(url).hostname.toLowerCase().replace(/^www\./, '') : null
}

const CORP = /[\s,]+(l\.?l\.?c\.?|inc\.?|corp\.?|corporation|incorporated|ltd\.?|co\.?|p\.?l\.?l\.?c\.?|p\.?c\.?)$/i

/** The name people know: no "LLC", and not in capitals throughout. */
export function publicName(value: string): string {
  let v = value.trim().replace(/\s+/g, ' ')
  while (CORP.test(v)) v = v.replace(CORP, '')
  if (v.length > 4 && v === v.toUpperCase()) {
    v = v.toLowerCase().replace(/(^|[\s&/(-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase())
  }
  return v
}

/** The same business under small spelling differences: no "the", no "LLC". */
export function matchKey(name: string): string {
  return nameKey(publicName(name)).replace(/^the /, '').replace(/ /g, '')
}

const NYC_ZIP = /^(10[0-4]|11[1-46])/
const FAR_ROCKAWAY = /^1169/

/** The city Page a business joins, or null when it stands on its own town. */
export function cityFor(town: string, state: string, zip: string | null): string | null {
  if (state === 'NY' && (NYC_ZIP.test(zip ?? '') || FAR_ROCKAWAY.test(zip ?? '') || nameKey(town) === 'new york'))
    return 'new-york-ny'
  const t = nameKey(town)
  return SEED_CITIES.find((c) => c.state === state && nameKey(c.cityText) === t)?.slug ?? null
}

/** Queens neighborhoods are many; the site writes them as Queens. */
export function townLabel(town: string, state: string, zip: string | null): string {
  if (state === 'NY' && zip) {
    if (/^112/.test(zip)) return 'Brooklyn'
    if (/^104/.test(zip)) return 'Bronx'
    if (/^103/.test(zip)) return 'Staten Island'
    if (/^10[0-2]/.test(zip)) return 'New York'
    if (/^(111|113|114|116)/.test(zip)) return 'Queens'
  }
  return publicName(town)
}

const str = (v: string | undefined) => v?.trim() || null

export const SOURCES: Source[] = [
  {
    key: 'nyc-sbs',
    label: 'NYC Department of Small Business Services, certified business list',
    page: 'https://data.cityofnewyork.us/d/ci93-uc8s',
    api: 'https://data.cityofnewyork.us/resource/ci93-uc8s.json',
    where: "ethnicity='BLACK'",
    toLead: (r) => ({
      record_id: r['account_number'] ?? '',
      name: publicName(str(r['vendor_dba']) ?? r['vendor_formal_name'] ?? ''),
      legal_name: str(r['vendor_formal_name']),
      town: townLabel(r['city'] ?? '', r['state'] ?? '', str(r['zip'])),
      state: r['state'] ?? '',
      zip: str(r['zip']),
      website: ownWebsite(r['website']),
      phone_key: phoneKey(r['telephone']),
      naics: str(r['id6_digit_naics_code']),
      line_of_work: str(r['naics_title']),
      certified_until: certifiedUntil(r['cert_renewal_date']),
    }),
  },
  {
    key: 'cincinnati',
    label: 'City of Cincinnati certified business list',
    page: 'https://data.cincinnati-oh.gov/d/2iq3-bugw',
    api: 'https://data.cincinnati-oh.gov/resource/2iq3-bugw.json',
    where: "ethnicity='BLACK'",
    toLead: () => {
      throw new Error('cincinnati: map its columns before using it (batch 2)')
    },
  },
]

export interface Existing {
  slug: string
  name: string
  city_text: string | null
  state: string | null
  website_url: string | null
  phone: string | null
}

export type Match = { kind: 'same' | 'unsure'; slug: string; why: string }

/**
 * Whether we already have this business. A shared website or phone with a
 * similar name is the same one; anything less certain goes to a person.
 */
export function findExisting(lead: Lead, pages: readonly Existing[]): Match | null {
  const keys = new Set([matchKey(lead.name), matchKey(lead.legal_name ?? lead.name)])
  const site = siteKey(lead.website)
  let unsure: Match | null = null
  for (const p of pages) {
    const sameName = keys.has(matchKey(p.name))
    const sameSite = site !== null && siteKey(p.website_url) === site
    const samePhone = lead.phone_key !== null && phoneKey(p.phone) === lead.phone_key
    if (sameSite) return { kind: 'same', slug: p.slug, why: 'same website' }
    if (sameName && (samePhone || (p.state === lead.state && nameKey(p.city_text) === nameKey(lead.town))))
      return { kind: 'same', slug: p.slug, why: 'same name and place' }
    if (samePhone) unsure ??= { kind: 'unsure', slug: p.slug, why: 'same phone, different name' }
    if (sameName) unsure ??= { kind: 'unsure', slug: p.slug, why: 'same name, different town' }
  }
  return unsure
}

/** One lead per business: the list repeats a firm under each of its names. */
export function dropRepeats(leads: readonly Lead[]): Lead[] {
  const seen = new Set<string>()
  return leads.filter((l) => {
    const keys = [`n:${matchKey(l.name)}:${l.state}`]
    const site = siteKey(l.website)
    if (site) keys.push(`s:${site}`)
    if (keys.some((k) => seen.has(k))) return false
    keys.forEach((k) => seen.add(k))
    return true
  })
}

export function slugFor(name: string, town: string, taken: ReadonlySet<string>): string {
  const base = nameKey(name).normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  const withTown = `${base}-${nameKey(town).replace(/[^a-z0-9]+/g, '-')}`
  for (const s of [base, withTown]) if (s && !taken.has(s)) return s
  for (let n = 2; ; n++) if (!taken.has(`${withTown}-${n}`)) return `${withTown}-${n}`
}

/**
 * Lines of work people shop or book for themselves, by industry code prefix.
 * Everything else waits for the business-to-business batch.
 */
const SHOPPER = [
  '722', '44', '45', '812', '713940', '624410', '6116', '6211', '6212', '6213', '541921', '541410',
  '5411', '541213', '561510', '315', '3118', '513130', '71211', '711130', '711190', '722330',
]
export const isShopperFacing = (naics: string | null) =>
  naics !== null && naics !== '812990' && naics !== '611699' && SHOPPER.some((p) => naics.startsWith(p))
