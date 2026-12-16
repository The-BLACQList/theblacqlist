import { TURNSTILE_ERROR } from '@/lib/security/turnstile'

/**
 * Ticket 370: copy and error mapping for "Resend Confirmation Email"
 * (lib/actions/auth/resendConfirmation.ts). Kept out of the 'use server' file,
 * which may export only async functions.
 *
 * The answer never says whether the address has an account, so the form can't
 * be used to test emails. Only a wait (Supabase's own rate limit) and a failed
 * robot check are told apart, because the person can act on those.
 */
export type ResendConfirmationState = { ok: true } | { error: string } | null

export const RESEND_SENT_MESSAGE =
  'If that email has an account waiting to be confirmed, a new link is on its way. It can take a minute.'
export const RESEND_WAIT_ERROR = 'Please wait a minute before asking for another link.'
export const RESEND_EMAIL_ERROR = 'Enter the email you signed up with.'

/** Sign-in's answer for an unconfirmed account; the page adds a resend link to it. */
export const EMAIL_NOT_CONFIRMED_ERROR = 'Please verify your email first. Check your inbox.'

export function mapResendError(error: {
  message?: string
  status?: number
  code?: string
}): { error: string } | null {
  const message = (error.message ?? '').toLowerCase()
  if (message.includes('captcha')) return { error: TURNSTILE_ERROR }
  if (
    error.status === 429 ||
    error.code === 'over_email_send_rate_limit' ||
    message.includes('rate limit') ||
    message.includes('security purposes')
  ) {
    return { error: RESEND_WAIT_ERROR }
  }
  return null
}
