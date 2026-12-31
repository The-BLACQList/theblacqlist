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
 * The fuller website import (ticket 475): up to four more pages, a Shopify
 * store's public product list, AI suggestions from the site's words, and finds
 * kept for after an upgrade. The founder chose 14 days' notice by email
 * (2026-12-23), so this one uses a dated switch: until effectiveAt, /privacy and
 * /terms show today's text with a banner and the /upcoming pages show the new
 * text. FEATURE_IMPORT_FULL_FILL and FEATURE_FILL_FROM_SITE stay off in
 * production until then.
 *
 * If the email slips, move effectiveOnLabel and effectiveAt together, and
 * deploy, before it goes out. scripts/ops/send-policy-notice.ts refuses to send
 * with fewer than IMPORT_NOTICE_DAYS left.
 */
export const IMPORT_UPDATE = {
  /**
   * The day the new text was posted at /upcoming. Set it to the merge day.
   * Ticket 491 (second legal review, founder 2026-12-24) added to the same
   * update, before any notice email went out.
   */
  postedOnLabel: 'December 26, 2026',
  /** Was January 12: the notice email missed December 28 (ticket 501, founder 2026-12-30). */
  effectiveOnLabel: 'January 19, 2027',
  /** Midnight Eastern at the start of the effective day (standard time, UTC-5). */
  effectiveAt: '2027-01-19T00:00:00-05:00',
} as const

export const IMPORT_NOTICE_DAYS = 14

/** True once the fuller-import text has taken effect. */
export function isImportUpdateInEffect(now: Date = new Date()): boolean {
  return now.getTime() >= new Date(IMPORT_UPDATE.effectiveAt).getTime()
}

/** The newest of several "Month D, YYYY" labels. */
export function latestLabel(...labels: string[]): string {
  return labels.reduce((a, b) => (Date.parse(b) > Date.parse(a) ? b : a))
}

/**
 * The line under the title of the fuller-import text. `postedOn` is a later
 * date when another line was posted after the import text.
 */
export function importUpdateSubtitle(
  now: Date = new Date(),
  postedOn: string = IMPORT_UPDATE.postedOnLabel
): string {
  const when = isImportUpdateInEffect(now) ? 'In effect since' : 'Takes effect'
  return `Last updated: ${postedOn} · ${when}: ${IMPORT_UPDATE.effectiveOnLabel}`
}

/** Whether an email finished at `now` still gives the full notice. */
export function importNoticeStillInTime(now: Date = new Date()): boolean {
  const left = new Date(IMPORT_UPDATE.effectiveAt).getTime() - now.getTime()
  return left >= IMPORT_NOTICE_DAYS * 24 * 60 * 60 * 1000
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
  // review 2026-12-05, no notice email). Then to the Black Institution line in
  // section 4 (ticket 508). Set it to the merge day.
  postedOnLabel: 'December 31, 2026',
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
  // then to the corrected usage data and community totals lines (ticket 475, founder
  // 2026-12-23): what we store is linked to a signed-in account, and a public total
  // can't promise that no one could work out a receipt. Set it to the merge day.
  // Ticket 485 (founder 2026-12-23) went live the same day: where a claim or a new
  // page came from, and utm_content.
  // Ticket 491 (second legal review, founder 2026-12-24): what the business sees on a
  // receipt, what Voyage and Anthropic get and keep, the two kinds of activity record,
  // and features this page didn't name. Same day as IMPORT_UPDATE.postedOnLabel.
  // Ticket 505 (founder 2026-12-30): the Cue filter can miss things. Set it to the merge day.
  postedOnLabel: 'December 31, 2026',
} as const

/**
 * Cookie Policy: the "Where You Came From" cookies (ticket 234), effective on
 * posting like the Privacy Policy lines above. Before this, the page showed the
 * October 2026 update's date (nextVersionSubtitle).
 * Change it if this text goes live on a later day.
 */
export const COOKIE_POLICY_UPDATE = {
  // Ticket 373 added Page Visits (blacq_sid). Was 'November 20, 2026' (ticket 234).
  // Ticket 485 (founder 2026-12-23): where a claim or new page came from, and
  // utm_content. Was 'December 16, 2026'. Set it to the merge day.
  postedOnLabel: 'December 24, 2026',
} as const

/**
 * Personalized Discover (ticket 441): the city picked on Discover, in both
 * policies. The lines and this date show only while discoverForYouOn(), so the
 * pages name the cookie exactly while we set it. The Privacy Policy has since
 * moved to a later date of its own (PRIVACY_PROVIDERS_UPDATE), so this one now
 * shows only under the Cookie Policy's title.
 * Change it to the day the switch goes on, if that's later. Once the fuller
 * import text shows (IMPORT_UPDATE), its date is the one under the title: if
 * this switch goes on after that, move this date into that subtitle too.
 */
export const DISCOVER_CITY_UPDATE = {
  postedOnLabel: 'December 23, 2026',
} as const

/**
 * The optional emails (ticket 361, FEATURE_HABITS): their Privacy Policy lines,
 * founder 2026-12-23. The lines and this date show only while the switch is on.
 * Set it to the day the switch goes on, in the deploy before it.
 */
export const HABIT_EMAILS_UPDATE = {
  postedOnLabel: 'December 24, 2026',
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
