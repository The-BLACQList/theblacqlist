// =============================================================================
// Forgot-password failure translation (ticket 328)
// =============================================================================
// forgotPasswordAction used to ignore the result of resetPasswordForEmail and
// always say "Check Your Inbox". A rate limit, a failed captcha and a broken
// recovery email all looked like success, so nobody could tell a reset had
// failed.
//
// Supabase answers an unknown email with a success and sends nothing, so the
// form still says "sent" for an address with no account. Nobody can use the
// form to find out which emails have accounts.
//
// It lives outside the action because a 'use server' file may only export async
// functions, and a pure mapper is worth testing directly.
// =============================================================================

import { TURNSTILE_ERROR } from '@/lib/security/turnstile'
import { AUTH_RATE_LIMITED_ERROR, type SupabaseAuthErrorLike } from '@/lib/auth/sign-up-errors'

export interface ForgotPasswordErrorCopy {
  error: string
  field: 'email' | 'general'
}

/** Shown when the send failed for a reason we did not recognise. Reported too. */
export const FORGOT_PASSWORD_SEND_FAILED: ForgotPasswordErrorCopy = {
  error: 'We could not send the reset email right now. Please try again in a few minutes.',
  field: 'general',
}

const RATE_LIMIT_CODES = ['over_email_send_rate_limit', 'over_request_rate_limit']
// "For security purposes, you can only request this after 60 seconds" is the
// per-address throttle; it carries over_email_send_rate_limit on newer SDKs.
const RATE_LIMIT_MESSAGES = ['rate limit', 'too many requests', 'security purposes']

const INVALID_EMAIL_CODES = ['email_address_invalid', 'validation_failed']
const INVALID_EMAIL_MESSAGES = ['invalid email', 'unable to validate email address']

/**
 * Translate a resetPasswordForEmail failure into copy a person can act on.
 * `report` is true when nothing matched: that is the case worth sending to
 * Sentry, because it is the one nobody can diagnose from the outside.
 */
export function mapForgotPasswordError(error: SupabaseAuthErrorLike): {
  copy: ForgotPasswordErrorCopy
  report: boolean
} {
  const code = error.code?.toLowerCase() ?? ''
  const message = error.message?.toLowerCase() ?? ''

  if (code === 'captcha_failed' || message.includes('captcha')) {
    return { copy: { error: TURNSTILE_ERROR, field: 'general' }, report: false }
  }
  if (RATE_LIMIT_CODES.includes(code) || RATE_LIMIT_MESSAGES.some((m) => message.includes(m))) {
    return { copy: { error: AUTH_RATE_LIMITED_ERROR, field: 'general' }, report: false }
  }
  if (
    INVALID_EMAIL_CODES.includes(code) ||
    INVALID_EMAIL_MESSAGES.some((m) => message.includes(m))
  ) {
    return {
      copy: {
        error: 'That email address does not look valid. Check it and try again.',
        field: 'email',
      },
      report: false,
    }
  }
  return { copy: FORGOT_PASSWORD_SEND_FAILED, report: true }
}
