// The October 2026 Privacy Policy, Terms and Cookie Policy update (AI writing
// help, bringing in a website, Cloudflare Turnstile). Ticket 139.
//
// The founder made this update take effect on the day it was posted,
// October 16, 2026, because real AI drafts went live that day (approved
// 2026-10-16, counsel review to follow). The notice email is now a "we've
// updated" message that goes out promptly after (scripts/ops/send-policy-notice.ts).
//
// The pages still switch on effectiveAt: before it, /privacy, /terms and
// /cookies show the current text with a banner and /privacy/upcoming (and the
// others) show the new text. After it, the main pages show the new text and the
// /upcoming pages redirect there. With effectiveAt already passed, the new text
// is what everyone sees. Reuse the same switch for a future dated update.
//
// Pure data and date math, so pages, the email template and tests can all use it.

export const POLICY_UPDATE = {
  /** The day the new text was posted. */
  postedOnLabel: 'October 16, 2026',
  /** The day the new text took effect, as people read it. */
  effectiveOnLabel: 'October 16, 2026',
  /** Midnight Eastern at the start of the effective day (daylight time, UTC-4). */
  effectiveAt: '2026-10-16T00:00:00-04:00',
} as const

export type PolicyVersion = 'current' | 'next'

/** True once the updated text has taken effect. */
export function isPolicyUpdateInEffect(now: Date = new Date()): boolean {
  return now.getTime() >= new Date(POLICY_UPDATE.effectiveAt).getTime()
}

/** Which text a live policy page shows right now. */
export function livePolicyVersion(now: Date = new Date()): PolicyVersion {
  return isPolicyUpdateInEffect(now) ? 'next' : 'current'
}

/** The line under a policy page's title for the updated text. */
export function nextVersionSubtitle(now: Date = new Date()): string {
  const posted = `Last updated: ${POLICY_UPDATE.postedOnLabel}`
  const inEffect = isPolicyUpdateInEffect(now)
  if (inEffect && POLICY_UPDATE.postedOnLabel === POLICY_UPDATE.effectiveOnLabel) return posted
  const when = inEffect ? 'In effect since' : 'Takes effect'
  return `${posted} · ${when}: ${POLICY_UPDATE.effectiveOnLabel}`
}

/**
 * How long a policy page's cached render may live. The switch to the new text
 * happens on the next render after the effective time, so this bounds how late
 * it can be.
 */
export const POLICY_PAGE_REVALIDATE_SECONDS = 3600

/**
 * Terms section 13, "Paid Plans and Billing" (ticket 144). The founder posted
 * it effective on posting, 2026-10-29, so it doesn't use the dated switch above.
 * Change this label if the Terms page goes live on a later day.
 */
export const TERMS_PAID_PLANS = {
  // Moved to the receipt reading update (ticket 163, PR #291), the Cue chat
  // (ticket 169), then owner-level plans (ticket 238: 13.1, 13.4, 13.7). Set it
  // to the day 238 deploys if that's later. Then to the company's legal name,
  // BLACQList, LLC (ticket 301, founder 2026-12-01). Then to the Community
  // Guidelines lines in sections 6, 8 and 12 (ticket 299, founder 2026-12-01).
  // Then to the spend data wording and the section 5 typo (ticket 318, founder
  // review 2026-12-05, no notice email).
  postedOnLabel: 'December 5, 2026',
  anchor: 'paid-plans',
} as const

/**
 * Privacy Policy section 6 adds OpenStreetMap (Nominatim), finding F3 of the
 * search zero-result log review (ticket 142). The founder approved it on
 * 2026-10-29, effective on posting, so it doesn't use the dated switch above.
 * Change this label if the page goes live on a later day.
 */
export const PRIVACY_PROVIDERS_UPDATE = {
  // Moved to the receipt reading update (ticket 163, PR #291) and the Cue chat (ticket 169),
  // then to the owner Cue (ticket 203), then to the home city line (ticket 230, live
  // 2026-11-16; founder chose to move the date, notice email held), then to the
  // review author names line (founder 2026-11-19), then to the sign-up source
  // line (ticket 234), then to the review reply lines (ticket 242, founder 2026-11-21),
  // then to the company's legal name, BLACQList, LLC (ticket 301, founder 2026-12-01),
  // then to "aggregated" spend data (ticket 318, founder review 2026-12-05, no notice email).
  // Change it if this text goes live on a later day.
  postedOnLabel: 'December 5, 2026',
} as const

/**
 * Cookie Policy: the "Where You Came From" cookies (ticket 234), effective on
 * posting like the Privacy Policy lines above. Before this, the page showed the
 * October 2026 update's date (nextVersionSubtitle).
 * Change it if this text goes live on a later day.
 */
export const COOKIE_POLICY_UPDATE = {
  // Ticket 373 added Page Visits (blacq_sid). Was 'November 20, 2026' (ticket 234).
  postedOnLabel: 'December 16, 2026',
} as const

/**
 * Personalized Discover (ticket 441): the city picked on Discover, in both
 * policies. The lines and this date show only while discoverForYouOn(), so the
 * pages name the cookie exactly while we set it.
 * Change it to the day the switch goes on, if that's later.
 */
export const DISCOVER_CITY_UPDATE = {
  postedOnLabel: 'December 23, 2026',
} as const

/**
 * Community Guidelines page, /guidelines (ticket 299, founder 2026-12-01):
 * respect everyone (ban), lift each other up (restrict), real photos, and how
 * we enforce. Effective on posting, like the other pre-launch updates.
 * Change it if this text goes live on a later day.
 */
export const COMMUNITY_GUIDELINES = {
  postedOnLabel: 'December 1, 2026',
  href: '/guidelines',
} as const
