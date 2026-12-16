// =============================================================================
// Email sign-in link (ticket 376, friction review D1)
// =============================================================================
// A second way into an existing account: type your email, get a link, tap it.
// The password form stays as it is.
//
// - Existing accounts only (`shouldCreateUser: false`). Sign-up keeps its role
//   pick and Terms checkbox, so a new person still goes through /sign-up.
// - An unknown email gets the same "Check Your Inbox" as a known one, so the
//   form can't be used to find out who has an account (same rule as the
//   forgot-password form, ticket 328).
// - `next` rides in the link itself, through `emailRedirectTo`, so the person
//   comes back to where they were.
//
// It lives outside the action because a 'use server' file may only export
// async functions, and pure helpers are worth testing directly.
// =============================================================================

import { TURNSTILE_ERROR } from '@/lib/security/turnstile'
import { AUTH_RATE_LIMITED_ERROR, type SupabaseAuthErrorLike } from '@/lib/auth/sign-up-errors'
import { safeNextOrNull } from '@/lib/services/auth/safeNext'

/** Marks an /auth/callback visit as an email sign-in, not a sign-up confirm. */
export const SIGN_IN_LINK_FLOW = 'sign_in'

/** The `error` code /sign-in shows when a sign-in link failed or expired. */
export const SIGN_IN_LINK_EXPIRED = 'sign_in_link_expired'

/**
 * Where the email link sends the person. Always carries `?flow=sign_in`, for
 * two reasons:
 * - the callback needs it to tell a sign-in from a sign-up confirm;
 * - the Supabase Magic Link template appends `&token_hash=…&type=magiclink`
 *   to `{{ .RedirectTo }}`, which only works if it already has a `?`.
 *
 * The callback forwards token_hash links to the /auth/confirm interstitial
 * with the query intact, so the same URL serves both the default template
 * (PKCE `?code`, same browser) and the token_hash one (any device).
 */
export function signInLinkRedirect(appUrl: string, next: string | null | undefined): string {
  const safe = safeNextOrNull(next)
  const query = new URLSearchParams({ flow: SIGN_IN_LINK_FLOW })
  if (safe) query.set('next', safe)
  return `${appUrl}/auth/callback?${query.toString()}`
}

export interface SignInLinkErrorCopy {
  error: string
  field: 'email' | 'general'
}

export const SIGN_IN_LINK_SEND_FAILED: SignInLinkErrorCopy = {
  error: 'We could not send the sign-in email right now. Please try again in a few minutes.',
  field: 'general',
}

const RATE_LIMIT_CODES = ['over_email_send_rate_limit', 'over_request_rate_limit']
const RATE_LIMIT_MESSAGES = ['rate limit', 'too many requests', 'security purposes']
const INVALID_EMAIL_CODES = ['email_address_invalid', 'validation_failed']
const INVALID_EMAIL_MESSAGES = ['invalid email', 'unable to validate email address']

/**
 * What to do with a signInWithOtp failure.
 *
 * - `silent`: answer "Check Your Inbox" anyway. With `shouldCreateUser: false`
 *   Supabase refuses an unknown email ("Signups not allowed for otp",
 *   `otp_disabled`); saying so would tell anyone which emails have accounts.
 *   A banned account is treated the same way: no email goes out, and nothing
 *   on this form says why.
 * - `copy`: show this message. `report` is true when nothing matched, the one
 *   case worth sending to Sentry.
 */
export function mapSignInLinkError(
  error: SupabaseAuthErrorLike
): { silent: true } | { silent: false; copy: SignInLinkErrorCopy; report: boolean } {
  const code = error.code?.toLowerCase() ?? ''
  const message = error.message?.toLowerCase() ?? ''

  if (
    code === 'otp_disabled' ||
    code === 'user_not_found' ||
    code === 'user_banned' ||
    message.includes('signups not allowed')
  ) {
    return { silent: true }
  }
  if (code === 'captcha_failed' || message.includes('captcha')) {
    return { silent: false, copy: { error: TURNSTILE_ERROR, field: 'general' }, report: false }
  }
  if (RATE_LIMIT_CODES.includes(code) || RATE_LIMIT_MESSAGES.some((m) => message.includes(m))) {
    return {
      silent: false,
      copy: { error: AUTH_RATE_LIMITED_ERROR, field: 'general' },
      report: false,
    }
  }
  if (
    INVALID_EMAIL_CODES.includes(code) ||
    INVALID_EMAIL_MESSAGES.some((m) => message.includes(m))
  ) {
    return {
      silent: false,
      copy: {
        error: 'That email address does not look valid. Check it and try again.',
        field: 'email',
      },
      report: false,
    }
  }
  return { silent: false, copy: SIGN_IN_LINK_SEND_FAILED, report: true }
}
