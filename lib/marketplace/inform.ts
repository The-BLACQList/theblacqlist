// Ticket 224: the INFORM Consumers Act rules for Shop sellers, as pure
// functions so the tests can pin them. The nightly job
// (lib/marketplace/informJob.ts) loads the data and writes the results.
//
// The rules are in docs/blacqlist/legal/marketplace/inform-act-compliance.md:
//
//   * A seller is "high volume" when, in any continuous 12-month period in
//     the last 24 months, it made 200 or more sales AND $5,000 or more in
//     gross revenue in Shop. Both in the same window.
//   * Then it has 10 days to give its details. Bank and tax ID come from
//     Stripe. Miss the 10 days and its sales are suspended (products hidden).
//     Not a strike.
//   * Once a year it confirms the details again, with the same 10 days.
//   * At $20,000 or more a year, its product pages show the seller details
//     (marketplace_seller_disclosure in the 224 migration).
//
// Status names follow the statute ("verified"). UI copy never says it: see
// INFORM_STATUS_LABELS.

export const INFORM_MIN_SALES = 200
export const INFORM_MIN_REVENUE_CENTS = 500_000
export const INFORM_DISCLOSURE_CENTS = 2_000_000
export const INFORM_GRACE_DAYS = 10
export const INFORM_CERTIFY_EVERY_DAYS = 365

const DAY_MS = 24 * 60 * 60 * 1000

export type InformStatus = 'not_required' | 'required' | 'verified' | 'suspended'

/** One paid sale (a seller_orders row), at the time the order was paid. */
export interface InformSale {
  at: Date
  /** Order value: items plus shipping, before sales tax. */
  cents: number
}

/** `date` plus `months` calendar months, clamped to the month's last day. */
export function addMonths(date: Date, months: number): Date {
  const d = new Date(date.getTime())
  const day = d.getUTCDate()
  d.setUTCDate(1)
  d.setUTCMonth(d.getUTCMonth() + months)
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
  d.setUTCDate(Math.min(day, last))
  return d
}

export interface InformWindow {
  /** Some 12-month window in the last 24 months has both thresholds. */
  highVolume: boolean
  /** Sales in the 12 months up to now (seller_accounts.sales_12m_count). */
  trailingCount: number
  /** Revenue in the 12 months up to now (seller_accounts.revenue_12m_cents). */
  trailingCents: number
}

/**
 * Checks every 12-month window in the last 24 months. The best window always
 * starts at some sale, so it is enough to try a window from each sale: a
 * two-pointer sweep over the sales in time order, O(n log n) for the sort.
 */
export function informWindow(sales: InformSale[], now: Date): InformWindow {
  const from = addMonths(now, -24)
  const yearAgo = addMonths(now, -12)
  const sorted = sales
    .filter((s) => s.at >= from && s.at <= now)
    .sort((a, b) => a.at.getTime() - b.at.getTime())

  let highVolume = false
  let right = 0
  let windowCents = 0
  for (let left = 0; left < sorted.length && !highVolume; left++) {
    const end = addMonths(sorted[left]!.at, 12)
    while (right < sorted.length && sorted[right]!.at < end) {
      windowCents += sorted[right]!.cents
      right++
    }
    if (right - left >= INFORM_MIN_SALES && windowCents >= INFORM_MIN_REVENUE_CENTS) highVolume = true
    windowCents -= sorted[left]!.cents
  }

  let trailingCount = 0
  let trailingCents = 0
  for (const s of sorted) {
    if (s.at > yearAgo) {
      trailingCount++
      trailingCents += s.cents
    }
  }
  return { highVolume, trailingCount, trailingCents }
}

/** The seller_accounts fields the rules read. */
export interface InformState {
  inform_status: InformStatus
  inform_required_at: string | null
  inform_certified_at: string | null
}

export type InformNotice = 'required' | 'yearly' | 'suspended'

export interface InformStep {
  /** The fields to write, or null when nothing changes. */
  patch: Partial<InformState> | null
  /** The email to send the seller, if any. */
  notice: InformNotice | null
}

const daysSince = (iso: string | null, now: Date) =>
  iso ? (now.getTime() - new Date(iso).getTime()) / DAY_MS : Infinity

/**
 * One nightly step for one seller. A seller never drops back to
 * "not_required" on its own: once high volume, the yearly check carries on,
 * which is the safer error.
 */
export function nextInformStep(state: InformState, highVolume: boolean, now: Date): InformStep {
  const at = now.toISOString()
  switch (state.inform_status) {
    case 'not_required':
      return highVolume
        ? { patch: { inform_status: 'required', inform_required_at: at }, notice: 'required' }
        : { patch: null, notice: null }
    case 'required':
      return daysSince(state.inform_required_at, now) >= INFORM_GRACE_DAYS
        ? { patch: { inform_status: 'suspended' }, notice: 'suspended' }
        : { patch: null, notice: null }
    case 'verified':
      return daysSince(state.inform_certified_at, now) >= INFORM_CERTIFY_EVERY_DAYS
        ? { patch: { inform_status: 'required', inform_required_at: at }, notice: 'yearly' }
        : { patch: null, notice: null }
    case 'suspended':
      return { patch: null, notice: null }
  }
}

/** The day the 10 days run out, for copy. Null when nothing is due. */
export function informDueAt(state: InformState): Date | null {
  if (state.inform_status !== 'required' || !state.inform_required_at) return null
  return new Date(new Date(state.inform_required_at).getTime() + INFORM_GRACE_DAYS * DAY_MS)
}

/** Seller-facing labels. Never "verified" (copy rule). */
export const INFORM_STATUS_LABELS: Record<InformStatus, string> = {
  not_required: 'Not Needed Yet',
  required: 'Details Needed',
  verified: 'Details on File',
  suspended: 'Sales Paused: Details Needed',
}

// ─── The seller's details ────────────────────────────────────────────────────

export interface InformDetails {
  legal_name: string
  address: {
    line1: string
    line2?: string
    city: string
    state: string
    postal_code: string
    country: 'US'
  }
  home_address_only: boolean
  personal_phone_only: boolean
}

export interface InformForm {
  legal_name: string
  line1: string
  line2: string
  city: string
  state: string
  postal_code: string
  contact_email: string
  contact_phone: string
  home_address_only: boolean
  personal_phone_only: boolean
}

export type InformFormResult =
  | { ok: true; details: InformDetails; contactEmail: string; contactPhone: string }
  | { ok: false; error: string }

const US_STATES = new Set(
  'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY PR'.split(
    ' '
  )
)

/** Checks the form a seller sends. Messages are seller-facing copy. */
export function parseInformForm(f: InformForm): InformFormResult {
  const t = (v: string) => v.trim()
  const legal = t(f.legal_name)
  const state = t(f.state).toUpperCase()
  const email = t(f.contact_email).toLowerCase()
  const phoneDigits = t(f.contact_phone).replace(/\D/g, '')
  if (legal.length < 2 || legal.length > 200) return { ok: false, error: 'Add your full legal name or business name.' }
  if (!t(f.line1) || !t(f.city)) return { ok: false, error: 'Add your street address and city.' }
  if (!US_STATES.has(state)) return { ok: false, error: 'Pick a US state.' }
  if (!/^\d{5}(-\d{4})?$/.test(t(f.postal_code))) return { ok: false, error: 'Add a 5 digit ZIP code.' }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'Add an email shoppers and we can reach.' }
  if (phoneDigits.length < 10 || phoneDigits.length > 11) return { ok: false, error: 'Add a 10 digit phone number.' }
  const line2 = t(f.line2)
  return {
    ok: true,
    details: {
      legal_name: legal,
      address: {
        line1: t(f.line1),
        ...(line2 ? { line2 } : {}),
        city: t(f.city),
        state,
        postal_code: t(f.postal_code),
        country: 'US',
      },
      home_address_only: f.home_address_only,
      personal_phone_only: f.personal_phone_only,
    },
    contactEmail: email,
    contactPhone: t(f.contact_phone),
  }
}

/** The disclosure block a product page shows, from marketplace_seller_disclosure. */
export interface SellerDisclosure {
  name: string
  line1?: string
  line2?: string
  city?: string
  postal_code?: string
  state?: string
  country?: string
  phone?: string
  email?: string
}

/** Address lines for the block: full, or state and country under the exception. */
export function disclosureAddress(d: SellerDisclosure): string[] {
  const place = [d.city, [d.state, d.postal_code].filter(Boolean).join(' ')].filter(Boolean).join(', ')
  return [d.line1, d.line2, place, d.country === 'US' ? 'United States' : d.country].filter(
    (l): l is string => Boolean(l)
  )
}
