import type { PhotoCandidate, SiteFindings, SocialKey } from '@/lib/import/read-site'
import { summarizeHours } from '@/lib/messaging/quickReplies'
import type { WeeklyHours } from '@/types'
import type { PreviewContact } from '@/components/listings/LivePagePreview'

// =============================================================================
// "Import from my website" on the edit page: what to offer (part C, 2026-11-13)
// =============================================================================
// Pure and client-safe. Turns what the reader found into one row per field,
// next to what the page has now. The owner ticks rows; `pairsFor` gives the
// form fields for the ticked ones, which go to updateListingContentAction like
// a card's own Save. A field that already has a value is never ticked for the
// owner, and nothing the page already says is offered again.
// =============================================================================

/** What the page has now, from FinishData. */
export interface PageNow {
  name: string
  description: string | null
  phone: string | null
  email: string | null
  websiteUrl: string | null
  addressLine1: string | null
  state: string | null
  zip: string | null
  hours: WeeklyHours | null
  socials: Record<SocialKey, string | null>
  /** "Atlanta, GA": the page's city, which an import never changes. */
  locationLabel: string | null
  // Ticket 398: what the fill rows compare against. Optional so the rows
  // above work without them.
  tagline?: string | null
  foundedYear?: number | null
  priceRange?: string | null
  metaTitle?: string | null
  metaDescription?: string | null
  ctaType?: string | null
  ctaUrl?: string | null
  hasLogo?: boolean
  /** Names of the services the page lists now. */
  serviceNames?: readonly string[]
  /** Questions the page answers now. */
  faqQuestions?: readonly string[]
  // Ticket 402: the page's category now.
  categoryId?: string | null
  categoryName?: string | null
  /**
   * True when the page can't stay where it is: on a top-level group, or on a
   * retired category. Then the import's category starts ticked.
   */
  categoryNeedsMove?: boolean
}

export interface ImportOptions {
  /** The plan's About limit in characters, or null for none. */
  aboutLimit: number | null
  /** False on Free (social links are a Starter feature, free on creator pages). */
  socialsAllowed: boolean
  /** False on creator pages, which have no hours card. */
  hasHours: boolean
  // Ticket 398.
  /** False on creator pages, which have no facts line (founded, price range). */
  hasFacts?: boolean
  /** Questions the plan has room for now, or null for no cap. 0 on Free. */
  faqRoom?: number | null
  /** True when the plan has no questions at all (Free). */
  faqNone?: boolean
  /** Ticket 402: false on creator pages, which pick their category on their own path. */
  hasCategory?: boolean
}

/** The card a row lands in, by anchor id, so it can be refreshed after saving. */
export type ImportCard =
  | 'basics'
  | 'about'
  | 'contact'
  | 'hours'
  | 'social'
  // Ticket 398.
  | 'facts'
  | 'main-button'
  | 'services'
  | 'faq'
  | 'google'
  | 'photos'

/**
 * How a ticked row saves (ticket 398). `content` rows go together to
 * updateListingContentAction; each service and question is its own add; the
 * button goes to updateCtaAction; the logo comes in with the photos.
 */
export type ImportRowKind = 'content' | 'service' | 'faq' | 'button' | 'logo' | 'category'

export interface ImportRow {
  key: string
  label: string
  /** What would be saved, as the owner reads it. */
  found: string
  /** What the page says now, or null when empty. */
  current: string | null
  card: ImportCard
  pairs: [string, string][]
  defaultChecked: boolean
  /** Why it can't be ticked, or null. */
  locked: string | null
  /** A short extra line, e.g. that the text was shortened. */
  note: string | null
  /** Name only: other names the site gives, for the owner to pick from. */
  options?: string[]
  /** How it saves; `content` when absent. */
  kind?: ImportRowKind
  /** Logo only: the image to show beside the row. */
  imageUrl?: string
  /** About only: the whole text when the plan's limit shortened it (ticket 399 keeps it). */
  full?: string
}

export const SOCIAL_FIELDS: Record<SocialKey, string> = {
  instagram: 'social_instagram',
  facebook: 'social_facebook',
  twitter: 'social_twitter',
  tiktok: 'social_tiktok',
  linkedin: 'social_linkedin',
  youtube: 'social_youtube',
}

const SOCIAL_LABELS: Record<SocialKey, string> = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  twitter: 'X (Twitter)',
  tiktok: 'TikTok',
  linkedin: 'LinkedIn',
  youtube: 'YouTube',
}

const NAME_MAX = 200

const blank = (v: string | null | undefined): boolean => !v || !v.trim()
const same = (a: string | null | undefined, b: string | null | undefined): boolean =>
  (a ?? '').trim().toLowerCase().replace(/\s+/g, ' ') === (b ?? '').trim().toLowerCase().replace(/\s+/g, ' ')
const digits = (v: string | null | undefined): string => (v ?? '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '')

/** Cuts text at the last sentence that fits, or at the limit when none does. */
export function fitText(text: string, max: number | null): string {
  const clean = text.trim()
  if (max === null || clean.length <= max) return clean
  const cut = clean.slice(0, max)
  const stop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '))
  return (stop > max / 2 ? cut.slice(0, stop + 1) : cut).trim()
}

function hoursText(hours: WeeklyHours | null): string | null {
  return hours ? summarizeHours(hours) : null
}

export function importRows(f: SiteFindings, now: PageNow, opts: ImportOptions): ImportRow[] {
  const rows: ImportRow[] = []
  const add = (row: Omit<ImportRow, 'defaultChecked' | 'locked' | 'note'> & { locked?: string | null; note?: string | null }) => {
    const locked = row.locked ?? null
    rows.push({
      ...row,
      locked,
      note: row.note ?? null,
      defaultChecked: row.current === null && locked === null,
    })
  }

  // The page already goes by one of the site's names: nothing to offer.
  const nameOptions = (f.nameOptions ?? []).map((n) => n.trim().slice(0, NAME_MAX)).filter(Boolean)
  const name = f.name?.trim().slice(0, NAME_MAX) || nameOptions[0] || ''
  if (name && !same(name, now.name) && !nameOptions.some((n) => same(n, now.name))) {
    add({
      key: 'name',
      label: 'Name',
      found: name,
      current: blank(now.name) ? null : now.name,
      card: 'basics',
      pairs: [['name', name]],
      options: nameOptions.length > 1 ? nameOptions : undefined,
    })
  }

  if (f.about?.trim()) {
    const about = fitText(f.about, opts.aboutLimit)
    if (about && !same(about, now.description)) {
      add({
        key: 'about',
        label: 'About',
        found: about,
        current: blank(now.description) ? null : now.description,
        card: 'about',
        pairs: [['description', about]],
        note:
          about.length < f.about.trim().length && opts.aboutLimit !== null
            ? `Shortened to fit your plan’s ${opts.aboutLimit} characters.`
            : null,
        ...(about.length < f.about.trim().length ? { full: f.about.trim() } : {}),
      })
    }
  }

  const phone = f.phones[0]?.trim()
  if (phone && digits(phone) !== digits(now.phone)) {
    add({ key: 'phone', label: 'Phone', found: phone, current: blank(now.phone) ? null : now.phone, card: 'contact', pairs: [['phone', phone]] })
  }

  const email = f.emails[0]?.trim()
  if (email && !same(email, now.email)) {
    add({ key: 'email', label: 'Email', found: email, current: blank(now.email) ? null : now.email, card: 'contact', pairs: [['email', email]] })
  }

  const website = f.website && /^https:\/\//i.test(f.website) ? f.website : null
  if (website && !same(website.replace(/\/$/, ''), (now.websiteUrl ?? '').replace(/\/$/, ''))) {
    add({
      key: 'website',
      label: 'Website',
      found: website,
      current: blank(now.websiteUrl) ? null : now.websiteUrl,
      card: 'contact',
      pairs: [['website_url', website]],
    })
  }

  // Street, state and zip. The page's city is chosen when the page is made
  // and doesn't change here; a different city on the site gets a note.
  const street = f.address?.street?.trim()
  if (street && !same(street, now.addressLine1)) {
    const state = f.address?.state?.trim() || now.state || ''
    const zip = f.address?.zip?.trim() || now.zip || ''
    const city = f.address?.city?.trim()
    const otherCity = city && now.locationLabel && !now.locationLabel.toLowerCase().includes(city.toLowerCase())
    add({
      key: 'address',
      label: 'Address',
      found: [street, [state, zip].filter(Boolean).join(' ')].filter(Boolean).join(', '),
      current: blank(now.addressLine1)
        ? null
        : [now.addressLine1, [now.state, now.zip].filter(Boolean).join(' ')].filter(Boolean).join(', '),
      card: 'contact',
      pairs: [
        ['address_line_1', street],
        ['state', state],
        ['zip', zip],
      ],
      note: otherCity ? `Your site says ${city}. Your page stays in ${now.locationLabel}.` : null,
    })
  }

  if (opts.hasHours && f.hours) {
    const found = hoursText(f.hours)
    const current = hoursText(now.hours)
    if (found && found !== current) {
      add({ key: 'hours', label: 'Hours', found, current, card: 'hours', pairs: [['hours', JSON.stringify(f.hours)]] })
    }
  }

  for (const key of Object.keys(SOCIAL_FIELDS) as SocialKey[]) {
    const url = f.socials[key]
    if (!url || !/^https:\/\//i.test(url) || same(url, now.socials[key])) continue
    add({
      key: `social:${key}`,
      label: SOCIAL_LABELS[key],
      found: url,
      current: blank(now.socials[key]) ? null : now.socials[key],
      card: 'social',
      pairs: [[SOCIAL_FIELDS[key], url]],
      locked: opts.socialsAllowed ? null : 'Social links are part of Starter.',
    })
  }

  return rows
}

/**
 * The rows with an About written from the site (by writing help) in place of
 * the one the site had. Fitted to the plan's limit, and offered even when the
 * page already has an About, since the owner asked for it.
 */
export function withAboutDraft(
  rows: readonly ImportRow[],
  draft: string,
  now: Pick<PageNow, 'description'>,
  aboutLimit: number | null
): ImportRow[] {
  const text = fitText(draft.replace(/\r\n?/g, '\n'), aboutLimit)
  const row: ImportRow = {
    key: 'about',
    label: 'About',
    found: text,
    current: blank(now.description) ? null : (now.description as string),
    card: 'about',
    pairs: text ? [['description', text]] : [],
    defaultChecked: true,
    locked: null,
    note:
      text.length < draft.trim().length && aboutLimit !== null
        ? `Shortened to fit your plan’s ${aboutLimit} characters.`
        : null,
    ...(text.length < draft.trim().length ? { full: draft.replace(/\r\n?/g, '\n').trim() } : {}),
  }
  const at = rows.findIndex((r) => r.key === 'about')
  if (at >= 0) return rows.map((r, i) => (i === at ? row : r))
  // Right after the name, where the about row would have been.
  const after = rows[0]?.key === 'name' ? 1 : 0
  return [...rows.slice(0, after), row, ...rows.slice(after)]
}

/**
 * The rows with the name the owner picked or typed. A blank name sends
 * nothing, so the page keeps the one it has.
 */
export function withNameChoice(rows: readonly ImportRow[], value: string): ImportRow[] {
  const name = value.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX)
  return rows.map((r) => (r.key === 'name' ? { ...r, found: name, pairs: name ? [['name', name]] : [] } : r))
}

/** The form fields for the ticked content rows. A locked row is never sent. */
export function pairsFor(rows: readonly ImportRow[], ticked: ReadonlySet<string>): [string, string][] {
  return rows
    .filter((r) => ticked.has(r.key) && r.locked === null && (r.kind ?? 'content') === 'content')
    .flatMap((r) => r.pairs)
}

/** The ticked, unlocked rows of one kind other than content (ticket 398). */
export function rowsOfKind(rows: readonly ImportRow[], ticked: ReadonlySet<string>, kind: ImportRowKind): ImportRow[] {
  return rows.filter((r) => ticked.has(r.key) && r.locked === null && (r.kind ?? 'content') === kind)
}

/** The cards the ticked rows land in, to refresh after saving. */
export function cardsFor(rows: readonly ImportRow[], ticked: ReadonlySet<string>): ImportCard[] {
  return [...new Set(rows.filter((r) => ticked.has(r.key) && r.locked === null).map((r) => r.card))]
}

/**
 * Photos worth offering, the site's suggested cover first, then its photos,
 * then logos, without repeats.
 */
export function photoChoices(f: SiteFindings, skip: string | null = null): PhotoCandidate[] {
  const rank = (p: PhotoCandidate) => (p.url === f.suggestedCover ? 0 : p.kind === 'photo' ? 1 : 2)
  // Ticket 398: the logo offered as the logo isn't offered again as a photo.
  const seen = new Set<string>(skip ? [skip] : [])
  return [...f.photos]
    .sort((a, b) => rank(a) - rank(b))
    .filter((p) => (seen.has(p.url) ? false : (seen.add(p.url), true)))
}

/** Questions the plan has room for now, or null for no cap (ticket 398). */
export function faqRoom(limit: number | null, count: number): number | null {
  return limit === null ? null : Math.max(0, limit - count)
}

/**
 * How many photos the owner can bring in now: the plan's room, or every
 * candidate on a plan with no cap. The sheet sends them in batches of one
 * import's worth (`chunk`), so this is no longer capped per import.
 */
export function photoRoom(limit: number | null, count: number, candidates: number): number {
  return Math.max(0, limit === null ? candidates : limit - count)
}

/** Splits a list into runs of at most `size`, in order. */
export function chunk<T>(items: readonly T[], size: number): T[][] {
  const step = Math.max(1, Math.floor(size))
  const out: T[][] = []
  for (let i = 0; i < items.length; i += step) out.push(items.slice(i, i + step))
  return out
}

/**
 * The contact block for the edit page's preview, from what the page has now.
 * The website shows as its host; social links by network name.
 */
export function previewContact(now: PageNow, hasHours: boolean): PreviewContact {
  let website: string | null = null
  if (!blank(now.websiteUrl)) {
    try {
      website = new URL(now.websiteUrl as string).host.replace(/^www\./, '')
    } catch {
      website = (now.websiteUrl as string).trim()
    }
  }
  const street = blank(now.addressLine1) ? null : (now.addressLine1 as string).trim()
  return {
    phone: blank(now.phone) ? null : (now.phone as string).trim(),
    website,
    address: street ? [street, now.locationLabel].filter(Boolean).join(', ') : null,
    hoursLine: hasHours ? hoursText(now.hours) : null,
    socials: (Object.keys(SOCIAL_LABELS) as SocialKey[]).filter((k) => !blank(now.socials[k])).map((k) => SOCIAL_LABELS[k]),
  }
}
