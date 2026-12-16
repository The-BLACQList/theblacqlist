'use server'

import { createClient } from '@/lib/supabase/server'
import { getAppUrl } from '@/lib/env'
import { TURNSTILE_TOKEN_FIELD } from '@/lib/security/turnstile'
import {
  RESEND_EMAIL_ERROR,
  mapResendError,
  type ResendConfirmationState,
} from '@/lib/auth/resend-confirmation'

/** Ticket 370: "Resend Confirmation Email". See lib/auth/resend-confirmation.ts. */
export async function resendConfirmationAction(
  _prev: ResendConfirmationState,
  formData: FormData
): Promise<ResendConfirmationState> {
  const email = formData.get('email')?.toString().trim() ?? ''
  if (!email || !email.includes('@') || email.length > 320) return { error: RESEND_EMAIL_ERROR }

  // Supabase checks the Turnstile token itself, as on sign-up.
  const captchaToken = formData.get(TURNSTILE_TOKEN_FIELD)?.toString() || undefined
  const supabase = await createClient()
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email,
    // Same target as sign-up (lib/actions/auth/signUp.ts), so the template
    // builds the same link. The place to return to is already on the account.
    options: { captchaToken, emailRedirectTo: `${getAppUrl()}/auth/callback` },
  })

  if (error) {
    const mapped = mapResendError(error)
    if (mapped) return mapped
  }
  return { ok: true }
}
