'use server'

import * as Sentry from '@sentry/nextjs'

import { createClient } from '@/lib/supabase/server'
import { getAppUrl } from '@/lib/env'
import { TURNSTILE_TOKEN_FIELD } from '@/lib/security/turnstile'
import { mapForgotPasswordError } from '@/lib/auth/forgot-password-errors'

export type ForgotPasswordState =
  | { error: string; field?: 'email' | 'general' }
  | { success: true; email: string }
  | null

export async function forgotPasswordAction(
  _prev: ForgotPasswordState,
  formData: FormData
): Promise<ForgotPasswordState> {
  const email = formData.get('email')?.toString().trim() ?? ''
  if (!email) return { error: 'Email is required.', field: 'email' }

  const redirectTo = `${getAppUrl()}/auth/callback?next=/reset-password`

  // Required once project-level CAPTCHA is enabled in Supabase — the recovery
  // endpoint enforces it alongside signup and password sign-in.
  const captchaToken = formData.get(TURNSTILE_TOKEN_FIELD)?.toString() || undefined

  const supabase = await createClient()
  // Supabase answers an unknown email with a success and sends nothing, so an
  // address with no account still lands on "Check Your Inbox" (no enumeration).
  // An error means the send itself failed: a rate limit, the captcha, or the
  // email. Ticket 328: those used to show "sent" too.
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo, captchaToken })

  if (error) {
    const { copy, report } = mapForgotPasswordError(error)
    if (report) {
      // scrubPii (lib/observability/sentry-scrub.ts) redacts any email in the
      // message; nothing from the form is attached.
      Sentry.captureException(new Error(`Forgot-password failure: ${error.message}`), {
        tags: {
          auth_action: 'forgot_password',
          auth_error_code: error.code ?? 'none',
          auth_error_status: String(error.status ?? 'none'),
        },
      })
    }
    return copy
  }

  return { success: true, email }
}
