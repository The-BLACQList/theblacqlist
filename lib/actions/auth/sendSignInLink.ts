'use server'

import * as Sentry from '@sentry/nextjs'

import { createClient } from '@/lib/supabase/server'
import { getAppUrl } from '@/lib/env'
import { TURNSTILE_TOKEN_FIELD } from '@/lib/security/turnstile'
import { mapSignInLinkError, signInLinkRedirect } from '@/lib/auth/sign-in-link'

export type SendSignInLinkState =
  | { error: string; field?: 'email' | 'general' }
  | { success: true; email: string }
  | null

/**
 * Ticket 376: email a one-time sign-in link to an existing account. See
 * lib/auth/sign-in-link.ts for the rules (existing accounts only, no hint
 * whether an email has an account, `next` kept in the link).
 */
export async function sendSignInLinkAction(
  _prev: SendSignInLinkState,
  formData: FormData
): Promise<SendSignInLinkState> {
  const email = formData.get('email')?.toString().trim() ?? ''
  if (!email) return { error: 'Email is required.', field: 'email' }

  const next = formData.get('next')?.toString() ?? null

  // Project-level CAPTCHA covers the OTP endpoint too (D4: Turnstile stays).
  const captchaToken = formData.get(TURNSTILE_TOKEN_FIELD)?.toString() || undefined

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: false,
      emailRedirectTo: signInLinkRedirect(getAppUrl(), next),
      captchaToken,
    },
  })

  if (error) {
    const mapped = mapSignInLinkError(error)
    if (mapped.silent) return { success: true, email }
    if (mapped.report) {
      // scrubPii (lib/observability/sentry-scrub.ts) redacts any email in the
      // message; nothing from the form is attached.
      Sentry.captureException(new Error(`Sign-in link failure: ${error.message}`), {
        tags: {
          auth_action: 'sign_in_link',
          auth_error_code: error.code ?? 'none',
          auth_error_status: String(error.status ?? 'none'),
        },
      })
    }
    return mapped.copy
  }

  return { success: true, email }
}
