'use client'

import { Suspense, useActionState, useState } from 'react'
import { useFormStatus } from 'react-dom'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Eye, EyeOff, Loader2 } from 'lucide-react'

import { signInAction } from '@/lib/actions/auth/signIn'
import { TurnstileWidget } from '@/components/security/TurnstileWidget'
import { EMAIL_NOT_CONFIRMED_ERROR } from '@/lib/auth/resend-confirmation'
import { SIGN_IN_LINK_EXPIRED } from '@/lib/auth/sign-in-link'
import { cn } from '@/lib/utils'

function SubmitButton() {
  const { pending } = useFormStatus()
  return (
    <button
      type="submit"
      disabled={pending}
      aria-label={pending ? 'Signing in…' : 'Sign in'}
      className="w-full h-11 rounded-full bg-brand-black text-white font-body font-bold text-sm hover:bg-charcoal transition-colors disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
    >
      {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
      {pending ? 'Signing in…' : 'Sign In'}
    </button>
  )
}

function SignInContent() {
  const searchParams = useSearchParams()
  const next = searchParams.get('next') ?? ''
  const error = searchParams.get('error')
  const accountDeleted = searchParams.get('deleted') === '1'
  // Set by the Save buttons when a signed-out visitor taps one. Since ticket
  // 370, coming back to the page finishes the Save (lib/saves/pendingSave.ts).
  const fromSave = searchParams.get('action') === 'save'

  const [state, action] = useActionState(signInAction, null)
  const [showPassword, setShowPassword] = useState(false)

  const generalError =
    state && 'error' in state && (!state.field || state.field === 'general') ? state.error : null
  const emailError = state && 'error' in state && state.field === 'email' ? state.error : null
  const passwordError = state && 'error' in state && state.field === 'password' ? state.error : null

  const isResetLinkExpired = error === 'reset_link_expired'
  // Ticket 376: an emailed sign-in link that failed, expired or was used.
  const isSignInLinkExpired = error === SIGN_IN_LINK_EXPIRED
  const signInLinkHref = next ? `/sign-in/link?next=${encodeURIComponent(next)}` : '/sign-in/link'
  const callbackError = isResetLinkExpired
    ? 'Your password-reset link is invalid or has expired.'
    : isSignInLinkExpired
      ? 'That sign-in link has expired or was already used.'
      : error === 'confirm_link_expired'
      ? 'That confirmation link is invalid or was already used. If you have already confirmed your email, just sign in.'
      : error === 'auth_callback_failed'
        ? 'That verification link has expired or is invalid. Please sign in again.'
        : null

  return (
    <>
      <h1 className="font-headline text-[26px] text-brand-black mb-1">Welcome Back</h1>
      <p className="font-subhead text-sm text-charcoal mb-6">
        {fromSave
          ? 'Sign in and we’ll save this place and take you right back to it.'
          : 'Sign in to your account on The BLACQList.'}
      </p>

      {accountDeleted && (
        <div
          role="status"
          className="mb-4 rounded-lg bg-green-50 border border-green-200 px-4 py-3 text-sm font-subhead text-green-700"
        >
          Your account and personal data have been deleted. Thanks for being part of the community.
        </div>
      )}

      {(generalError ?? callbackError) && (
        <div
          role="alert"
          className="mb-4 rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm font-subhead text-red-700"
        >
          {generalError ?? callbackError}{' '}
          {generalError === EMAIL_NOT_CONFIRMED_ERROR && (
            <Link
              href="/verify-email"
              className="underline underline-offset-2 font-semibold"
            >
              Resend Confirmation Email
            </Link>
          )}
          {isResetLinkExpired && !generalError && (
            <Link href="/forgot-password" className="underline underline-offset-2 font-semibold">
              Request a New Link
            </Link>
          )}
          {isSignInLinkExpired && !generalError && (
            <Link href={signInLinkHref} className="underline underline-offset-2 font-semibold">
              Send a New Link
            </Link>
          )}
        </div>
      )}

      <form action={action} noValidate className="flex flex-col gap-4">
        {/* Preserve next param */}
        {next && <input type="hidden" name="next" value={next} />}

        {/* Email */}
        <div className="flex flex-col gap-1">
          <label htmlFor="email" className="font-subhead text-sm font-semibold text-brand-black">
            Email Address
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            aria-describedby={emailError ? 'email-error' : undefined}
            aria-invalid={!!emailError}
            className={cn(
              'h-11 rounded-lg border bg-white font-subhead text-sm text-brand-black px-3 placeholder:text-charcoal-faint focus:outline-none focus:ring-2 focus:ring-brand-black/20 focus:border-brand-black',
              emailError ? 'border-red-400' : 'border-charcoal/30'
            )}
            placeholder="you@example.com"
          />
          {emailError && (
            <p id="email-error" role="alert" className="text-xs font-subhead text-red-600 mt-0.5">
              {emailError}
            </p>
          )}
        </div>

        {/* Password */}
        <div className="flex flex-col gap-1">
          <label htmlFor="password" className="font-subhead text-sm font-semibold text-brand-black">
            Password
          </label>
          <div className="relative">
            <input
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              aria-describedby={passwordError ? 'password-error' : undefined}
              aria-invalid={!!passwordError}
              className={cn(
                'w-full h-11 rounded-lg border bg-white font-subhead text-sm text-brand-black px-3 pr-11 placeholder:text-charcoal-faint focus:outline-none focus:ring-2 focus:ring-brand-black/20 focus:border-brand-black',
                passwordError ? 'border-red-400' : 'border-charcoal/30'
              )}
              placeholder="••••••••"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-0 top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-lg text-charcoal-soft hover:text-charcoal transition-colors"
            >
              {showPassword ? (
                <EyeOff className="size-4" aria-hidden="true" />
              ) : (
                <Eye className="size-4" aria-hidden="true" />
              )}
            </button>
          </div>
          {passwordError && (
            <p
              id="password-error"
              role="alert"
              className="text-xs font-subhead text-red-600 mt-0.5"
            >
              {passwordError}
            </p>
          )}
          <div className="flex justify-end">
            <Link
              href="/forgot-password"
              className="inline-flex min-h-11 items-center text-xs font-subhead text-charcoal hover:text-brand-black underline underline-offset-2 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-black/20"
            >
              Forgot Password?
            </Link>
          </div>
        </div>

        <TurnstileWidget className="mt-2" resetKey={state} />

        <div className="mt-2">
          <SubmitButton />
        </div>
      </form>

      {/* Ticket 376 (D1): a second way in, for anyone who'd rather not type a password. */}
      <p className="text-center text-sm font-subhead text-charcoal mt-6">
        <Link
          href={signInLinkHref}
          className="inline-flex min-h-11 items-center font-semibold text-brand-black hover:underline underline-offset-2"
        >
          Email Me a Sign-In Link
        </Link>
      </p>

      <p className="text-center text-sm font-subhead text-charcoal">
        Don&apos;t have an account?{' '}
        <Link
          href={next ? `/sign-up?next=${encodeURIComponent(next)}` : '/sign-up'}
          className="inline-flex min-h-11 items-center font-semibold text-brand-black hover:underline underline-offset-2"
        >
          Sign up, it&apos;s free
        </Link>
      </p>
    </>
  )
}

export default function SignInPage() {
  return (
    <Suspense>
      <SignInContent />
    </Suspense>
  )
}
