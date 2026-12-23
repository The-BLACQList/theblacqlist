'use server'

import * as Sentry from '@sentry/nextjs'
import { cookies } from 'next/headers'

import { SERVER_ONLY_EVENTS } from '@/lib/analytics/constants'
import { FIRST_TOUCH_COOKIE, decodeFirstTouch } from '@/lib/analytics/first-touch'
import { trackServerEvent } from '@/lib/analytics/server'
import { createClient } from '@/lib/supabase/server'
import { getAppUrl } from '@/lib/env'
import { TURNSTILE_ERROR, TURNSTILE_TOKEN_FIELD } from '@/lib/security/turnstile'
import { safeNextOrNull } from '@/lib/services/auth/safeNext'
import { SIGNUP_NEXT_KEY, WELCOME_PENDING_KEY } from '@/lib/services/auth/signupResume'
import { passwordPolicyError } from '@/lib/auth/password-policy'
import {
  isSuppressedDuplicate,
  mapSignUpError,
  SIGN_UP_ALREADY_REGISTERED,
  SIGN_UP_UNKNOWN_ERROR,
  type SignUpField,
} from '@/lib/auth/sign-up-errors'

type SignUpState = { error: string; field?: SignUpField } | { success: true; email: string } | null

export async function signUpAction(_prev: SignUpState, formData: FormData): Promise<SignUpState> {
  const email = formData.get('email')?.toString().trim() ?? ''
  const password = formData.get('password')?.toString() ?? ''
  const displayName = formData.get('displayName')?.toString().trim() ?? ''
  const role = formData.get('role')?.toString() ?? 'supporter'
  const onboardingIntent = formData.get('onboardingIntent')?.toString() ?? ''
  // Ticket 370: where the person was going when sign-up interrupted them (the
  // listing they tried to save, the plan they picked). The confirm email always
  // lands on /onboarding, so the place is kept on the account instead and
  // onboarding sends them there when it finishes. Works when the email is
  // opened on another device too. Only a path on this site is kept.
  const signupNext = safeNextOrNull(formData.get('next')?.toString())

  if (!displayName) return { error: 'Display name is required.', field: 'displayName' }
  if (displayName.length > 100)
    return {
      error: 'Display name must be 100 characters or fewer.',
      field: 'displayName',
    }
  if (!email) return { error: 'Email is required.', field: 'email' }
  // Same rule as the live checklist on the page and the Supabase Auth setting.
  // Refusing here, before signUp(), means a weak password never spends the
  // single-use Turnstile token below.
  const passwordError = passwordPolicyError(password)
  if (passwordError) return { error: passwordError, field: 'password' }

  const supabase = await createClient()

  const redirectTo = `${getAppUrl()}/auth/callback`

  // Supabase verifies this token itself (Authentication → Attack Protection).
  // We do NOT also call siteverify — a Turnstile token is single-use, so a
  // second verification would fail. Enforcing at the auth endpoint is the whole
  // point: /auth/v1/signup is reachable directly with the public anon key, so a
  // check living only in this server action would protect nothing.
  const captchaToken = formData.get(TURNSTILE_TOKEN_FIELD)?.toString() || undefined

  // Where the account came from. /join sets bl_src=flyer when the flyer code
  // checks out. While the coming-soon gate is up, every other sign-up arrived
  // through the emailed invite link; once it is down (ticket 234), the rest are
  // 'public'. Only these fixed values are stored, so a tampered cookie cannot
  // write an arbitrary string into user metadata or the analytics table.
  const jar = await cookies()
  const sourceCookie = jar.get('bl_src')?.value
  const gated = process.env.COMING_SOON_MODE === 'true'
  const signupSource = sourceCookie === 'flyer' ? 'flyer' : gated ? 'invite' : 'public'

  // Campaign tags and the referring site from the visitor's first arrival, kept
  // by proxy.ts in bl_ft (lib/analytics/first-touch.ts). decodeFirstTouch cleans
  // every field again, because the browser can send anything.
  const touch = decodeFirstTouch(jar.get(FIRST_TOUCH_COOKIE)?.value) ?? {}
  const touchMetadata = {
    ...(touch.utm_source && { signup_utm_source: touch.utm_source }),
    ...(touch.utm_medium && { signup_utm_medium: touch.utm_medium }),
    ...(touch.utm_campaign && { signup_utm_campaign: touch.utm_campaign }),
    ...(touch.utm_content && { signup_utm_content: touch.utm_content }),
    ...(touch.referrer && { signup_referrer: touch.referrer }),
  }

  // `data` is captured, not discarded. It carries the only signal that a
  // duplicate account exists once email confirmation is on — see
  // isSuppressedDuplicate below.
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      captchaToken,
      emailRedirectTo: redirectTo,
      data: {
        display_name: displayName,
        // Maps to DB role on first onboarding step; stored in metadata until
        // schema migration runs and setOnboardingRole can write to user_roles.
        onboarding_role: role,
        onboarding_intent: onboardingIntent,
        signup_source: signupSource,
        // The welcome email now goes out when onboarding first finishes (after
        // the email is confirmed), so it no longer competes with the confirm
        // link. The flag means accounts made before this change never get a
        // second welcome.
        [WELCOME_PENDING_KEY]: true,
        ...(signupNext && { [SIGNUP_NEXT_KEY]: signupNext }),
        ...touchMetadata,
      },
    },
  })

  if (error) {
    // Captcha stays here: TURNSTILE_ERROR is shared with sign-in and belongs to
    // the security module, not to the sign-up error table.
    if (error.message.toLowerCase().includes('captcha')) {
      return { error: TURNSTILE_ERROR, field: 'general' }
    }

    const mapped = mapSignUpError(error)
    if (mapped) return mapped

    // An unmatched failure is the one nobody can diagnose, so it is the one
    // worth reporting. scrubPii (lib/observability/sentry-scrub.ts) redacts any
    // email or phone substring out of the message before it leaves the process;
    // nothing from the form is attached here.
    Sentry.captureException(new Error(`Unmapped sign-up failure: ${error.message}`), {
      tags: {
        auth_action: 'sign_up',
        auth_error_code: error.code ?? 'none',
        auth_error_status: String(error.status ?? 'none'),
      },
    })
    return SIGN_UP_UNKNOWN_ERROR
  }

  // Email confirmation on ⇒ Supabase answers a duplicate sign-up with a fake
  // success rather than an error, so this check runs on the success path. Without
  // it the person is told to watch an inbox that will never receive anything.
  if (isSuppressedDuplicate(data)) {
    return SIGN_UP_ALREADY_REGISTERED
  }

  // Counts sign-ups by where they came from, for the Go/No-Go and the weekly
  // numbers. Deliberately no user_id and no email: the account is unconfirmed
  // at this point and the count is all the question needs.
  trackServerEvent({
    event_name: SERVER_ONLY_EVENTS.SIGN_UP_COMPLETED,
    properties: { source: signupSource, role, ...touch },
  })

  return { success: true, email }
}
