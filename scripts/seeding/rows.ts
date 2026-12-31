/**
 * National seeding, step 2 (ticket 507): a checked business plus the words
 * written for it becomes a seed row. Pure, so the privacy rules can be tested:
 * no owner names or legal names, and a street or phone only when the business
 * shows it on its own site.
 */

import { nameKey } from '../../lib/admin/pageMarks'
import { cityFor, phoneKey, slugFor, SOURCES } from './leads'
import type { Institution } from './proof'
import type { Checked } from './site'

/** What a person writes for one business, after reading its site. */
export interface Copy {
  name: string
  category: string
  location: string
  cta: string
  town: string
  /** Only when its public address is in another state than the record's. */
  state?: string
  street?: string
  zip?: string
  /** [lat, lng], written by pins.ts. */
  pin?: [number, number]
  phone?: string
  founded?: number
  /** Set to null when the site links to somebody else's Instagram. */
  instagram?: null
  /** What a person saw that ties the site to the record, when the check was unsure. */
  match?: string
  tagline: string
  description: string
}

const digits = (s: string) => s.replace(/\D/g, '')

/** What stops this business from going live, one line each. */
export function rowProblems(lead: Checked, copy: Copy, today: string): string[] {
  const problems: string[] = []
  const site = lead.site
  const seen = lead.verdict === 'unsure' && site && !site.parked && copy.match?.trim()
  if (!site || (lead.verdict !== 'ready' && !seen)) problems.push(`website check says ${lead.verdict}: ${lead.why}`)
  if (lead.already) problems.push(`may already be listed: ${lead.already}`)
  if (lead.certified_until && lead.certified_until < today) problems.push(`certification ended ${lead.certified_until}`)
  if (!site) return problems

  const shown = `${site.about ?? ''} ${site.text} ${site.addresses.join(' ')}`
  if (copy.phone) {
    const key = phoneKey(copy.phone)
    if (!key || !(site.phones.some((p) => phoneKey(p) === key) || digits(shown).includes(key)))
      problems.push(`phone ${copy.phone} is not on its site`)
  }
  if (copy.street) {
    const [number = '', ...rest] = copy.street.split(' ')
    const word = nameKey(rest.find((w) => w.length > 3) ?? rest[0])
    const houses = [...shown.matchAll(/\d[\d-]*/g)].filter((m) => digits(m[0]) === digits(number))
    if (!houses.some((m) => nameKey(shown.slice(m.index, m.index + 60)).includes(word)))
      problems.push(`street ${copy.street} is not on its site`)
  }
  if (!copy.street && copy.zip) problems.push('has a zip but no street; show the town only')
  if (copy.founded && !shown.includes(String(copy.founded))) problems.push(`year ${copy.founded} is not on its site`)
  return problems
}

const institutionNote = (p: NonNullable<Checked['proof']>, kind: Institution) => {
  const words = kind === 'nonprofit' || kind === 'public'
  const led = words ? `, and ${p.owned_by === 'news' ? 'a news article or outside record says' : 'its own words say'} it is Black-led or devoted to Black communities, history or culture` : ''
  return `Black Institution: ${NOT_OWNED[kind]}${led}.${p.active_year ? ` Active in ${p.active_year}` : ' On this year\'s list'}`
}

const SAID_BY = {
  site: 'its own site says so',
  news: 'a news article says so',
  owner: 'the owner says so in an interview, press release or sponsored post',
}
const NOT_OWNED: Record<Institution, string> = {
  college: 'the federal college list names it a historically Black college or university',
  credit_union: 'the federal credit union list names it a Black American credit union',
  nonprofit: 'the IRS lists it as a nonprofit',
  public: 'a city, county or state runs it',
}
const proofNote = (p: NonNullable<Checked['proof']>) =>
  p.institution ? institutionNote(p, p.institution) : `Black-owned: ${SAID_BY[p.owned_by]}. Active in ${p.active_year}${p.npi ? '. The owner is active in the federal clinician registry' : ''}`

export function toRow(lead: Checked, copy: Copy, taken: ReadonlySet<string>) {
  const source = SOURCES.find((s) => s.key === lead.source)
  const proof = lead.proof
  if (!(source || proof) || !lead.site) throw new Error(`${lead.record_id}: no source or no website check`)
  const url = new URL(lead.site.url)
  const website = `${url.origin}${url.pathname === '/' ? '' : url.pathname}`
  const state = copy.state ?? lead.state
  const handle = copy.instagram === null ? null : lead.site.instagram
  return {
    name: copy.name,
    slug: slugFor(copy.name, copy.town, taken),
    tagline: copy.tagline,
    description: copy.description,
    listing_type: 'business',
    city_slug: cityFor(copy.town, state, copy.zip ?? lead.zip),
    category_slug: copy.category,
    location_type: copy.location,
    status: 'published',
    is_featured: false,
    ownership_label: proof?.institution ? 'black_institution' : 'black_owned',
    address_line_1: copy.street ?? null,
    city_text: copy.town,
    state,
    zip: copy.zip ?? null,
    lat: copy.street && copy.pin ? copy.pin[0] : null,
    lng: copy.street && copy.pin ? copy.pin[1] : null,
    phone: copy.phone ?? null,
    website_url: website,
    social_instagram: handle ? `https://www.instagram.com/${handle}` : null,
    cta_type: copy.cta,
    // Without a link the site's button dials the phone, or only scrolls the page.
    cta_url: copy.cta === 'call' ? null : website,
    price_range: null,
    founded_year: copy.founded ?? null,
    hours: [],
    links: [],
    _verified: {
      on: lead.checked_on,
      verdict: 'open',
      sources: proof ? [...new Set([proof.owned_url, proof.active_url, website])] : [source!.page, website],
      record: `${lead.source}:${lead.record_id}`,
      note: `${proof ? proofNote(proof) : `Black-owned: ${source!.label}${lead.certified_until ? `, certified through ${lead.certified_until}` : ''}`}. Open: its own website works, ${copy.match?.trim() || lead.why}.`,
    },
  }
}
export type SeedRow = ReturnType<typeof toRow>

const cell = (v: unknown) => `"${String(v ?? '').replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`

/** The founder's review sheet: one line per page, with the proof to click. */
export function reviewCsv(rows: readonly SeedRow[]): string {
  const head = ['Keep / Edit / Remove', 'Notes', 'Name', 'Town', 'State', 'Category', 'Tagline', 'Description', 'Website', 'Street', 'Phone', 'Instagram', 'Proof', 'Record', 'Slug']
  const body = rows.map((r) =>
    ['', '', r.name, r.city_text, r.state, r.category_slug, r.tagline, r.description, r.website_url, r.address_line_1, r.phone, r.social_instagram, r._verified.note, r._verified.record, r.slug]
      .map(cell)
      .join(',')
  )
  return `${[head.map(cell).join(','), ...body].join('\n')}\n`
}

/** What undo.ts reads about a page before it touches it. */
export interface PageState {
  owner_user_id: string | null
  claim_id: string | null
  trust_tier: string
  last_edited_by_owner_at: string | null
  last_admin_updated_at: string | null
  review_count: number
}

/** Why undoing a batch must leave this page alone, or null when it may go. */
export function keepReason(page: PageState, claims: number): string | null {
  if (page.owner_user_id || page.claim_id || page.trust_tier !== 'unclaimed') return 'claimed'
  if (claims > 0) return 'has a claim waiting'
  if (page.last_edited_by_owner_at || page.last_admin_updated_at) return 'edited since'
  if (page.review_count > 0) return 'has reviews'
  return null
}

/** The pin in a Census answer, only when house number and ZIP both match. */
export function pinFrom(answer: unknown, copy: Pick<Copy, 'street' | 'zip'>): [number, number] | null {
  const matches = (answer as { result?: { addressMatches?: { matchedAddress: string; coordinates: { x: number; y: number } }[] } })?.result?.addressMatches ?? []
  const house = copy.street?.match(/^\d+(?:-\d+)?/)?.[0]
  const hit = matches.find((m) => house && m.matchedAddress.startsWith(`${house} `) && m.matchedAddress.endsWith(` ${copy.zip}`))
  return hit ? [Number(hit.coordinates.y.toFixed(6)), Number(hit.coordinates.x.toFixed(6))] : null
}
