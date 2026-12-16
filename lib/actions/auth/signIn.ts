'use server'

import { EMAIL_NOT_CONFIRMED_ERROR } from '@/lib/auth/resend-confirmation'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { TURNSTILE_ERROR, TURNSTILE_TOKEN_FIELD } from '@/lib/security/turnstile'
import { postSignInDestination } from '@/lib/services/auth/onboarding'
import { ownsAnyPage } from '@/lib/messaging/loaders'
import { ACCOUNT_CANT_SIGN_IN_ERROR } from '@/lib/account/standingRules'

type SignInField = 'email' | 'password' | 'general'

type SignInState = { error: string; field?: SignInField } | { success: true } | null

export async function signInAction(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const email = formData.get('email')?.toString().trim() ?? ''
  const password = formData.get('password')?.toString() ?? ''
  const next = formData.get('next')?.toString() ?? null

  if (!email) return { error: 'Email is required.', field: 'email' }
  if (!password) return { error: 'Password is required.', field: 'password' }

  const supabase = await createClient()
  // Enabling project-level CAPTCHA in Supabase makes captchaToken required on
  // every password/recovery endpoint at once — sign-in included. Verified by
  // Supabase, not by us (single-use token; see lib/security/turnstile.ts).
  const captchaToken = formData.get(TURNSTILE_TOKEN_FIELD)?.toString() || undefined
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
    options: { captchaToken },
  })

  if (error) {
    if (error.message.includes('Invalid login') || error.message.includes('invalid credentials')) {
      return { error: 'Incorrect email or password.', field: 'general' }
    }
    if (error.message.toLowerCase().includes('email not confirmed')) {
      return {
        error: EMAIL_NOT_CONFIRMED_ERROR,
        field: 'general',
      }
    }
    // Ticket 303: a banned account. Supabase Auth answers user_banned whatever
    // the password (checked on staging), so this says nothing its public
    // sign-in endpoint doesn't already say. The ban email has the reason.
    if (error.code === 'user_banned' || error.message.toLowerCase().includes('banned')) {
      return { error: ACCOUNT_CANT_SIGN_IN_ERROR, field: 'general' }
    }
    if (error.message.toLowerCase().includes('captcha')) {
      return { error: TURNSTILE_ERROR, field: 'general' }
    }
    return { error: 'Something went wrong. Please try again.', field: 'general' }
  }

  // An account whose confirmation link failed (other device, mail prefetch,
  // different hostname) has a confirmed email but never saw onboarding. Sign-in
  // is its second door — see lib/services/auth/onboarding.ts.
  // Owners land on Business Home (ticket 252) unless `next` says otherwise.
  // A failed read just means /account.
  const ownsPages = await ownsAnyPage(supabase, data.user.id).catch(() => false)
  redirect(postSignInDestination(next, data.user, ownsPages))
}
