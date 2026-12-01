// Account standing (ticket 303). Pure values and helpers, safe for client
// components. Server reads and the post check are in lib/account/standing.ts.
//
// Founder rules of 2026-12-01 (/guidelines):
//   racist or discriminatory language or behavior  -> banned
//   behavior against uplifting Black-owned businesses -> restricted
// A person always decides. Nothing in the code restricts or bans on its own.

export const STANDING_STATUSES = ['restricted', 'banned'] as const
export type StandingStatus = (typeof STANDING_STATUSES)[number]

/** Same list as the account_standing.reason_code CHECK (20261211000000). */
export const STANDING_REASON_CODES = ['hate_or_discrimination', 'against_mission', 'other'] as const
export type StandingReasonCode = (typeof STANDING_REASON_CODES)[number]

/** Admin form labels (Title Case). */
export const STANDING_REASON_LABELS: Record<StandingReasonCode, string> = {
  hate_or_discrimination: 'Racist or Discriminatory',
  against_mission: 'Against Our Mission',
  other: 'Other',
}

/** The reason as the account holder reads it in the email (plain words). */
export const STANDING_REASON_PLAIN: Record<StandingReasonCode, string> = {
  hate_or_discrimination: 'racist or discriminatory language or behavior',
  against_mission: 'behavior that works against our goal of uplifting Black-owned businesses',
  other: 'behavior that breaks our Community Guidelines',
}

export const ACCOUNT_CANT_POST_ERROR = "Your account can't post right now. See your email for details."

/** Sign-in refused for a banned account. The ban email has the reason and the appeal. */
export const ACCOUNT_CANT_SIGN_IN_ERROR = "This account can't sign in. See your email for details."

/** Error code for API routes (403). */
export const ACCOUNT_RESTRICTED_CODE = 'ACCOUNT_RESTRICTED'

/** Typed to confirm a ban in the admin form. */
export const BAN_CONFIRM_WORD = 'BAN'

export const APPEAL_DAYS = 14

/** Long enough to mean "until lifted" (about 100 years). */
export const BAN_DURATION = '876000h'

export const GUIDELINES_URL = 'https://theblacqlist.com/guidelines'

export const NOTE_MAX = 1000

export function isStandingReasonCode(value: unknown): value is StandingReasonCode {
  return typeof value === 'string' && (STANDING_REASON_CODES as readonly string[]).includes(value)
}

export interface StandingRow {
  status: string
  reason_code: string
  note: string
  set_at: string
  appeal_until: string
  appeal_received_at: string | null
  lifted_at: string | null
}

/** In force while not lifted. */
export function standingInForce(row: StandingRow | null | undefined): StandingStatus | null {
  if (!row || row.lifted_at) return null
  return row.status === 'banned' ? 'banned' : row.status === 'restricted' ? 'restricted' : null
}

/** Can the account still send its one appeal at `now`? */
export function canStillAppeal(row: StandingRow | null | undefined, now: Date = new Date()): boolean {
  if (!standingInForce(row) || !row || row.appeal_received_at) return false
  return now.getTime() <= new Date(row.appeal_until).getTime()
}

/** "December 15, 2026" in Eastern time, for emails and the admin page. */
export function formatAppealDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'America/New_York',
  })
}

/** Reads and checks the admin form's reason and note. */
export function parseStandingInput(
  formData: FormData
): { ok: true; reasonCode: StandingReasonCode; note: string } | { ok: false; error: string } {
  const reason = formData.get('reason_code')?.toString() ?? ''
  if (!isStandingReasonCode(reason)) return { ok: false, error: 'Choose a reason.' }
  const note = (formData.get('note')?.toString() ?? '').trim()
  if (!note) return { ok: false, error: 'Add a note saying what happened.' }
  if (note.length > NOTE_MAX) return { ok: false, error: `Keep the note under ${NOTE_MAX} characters.` }
  return { ok: true, reasonCode: reason, note }
}
