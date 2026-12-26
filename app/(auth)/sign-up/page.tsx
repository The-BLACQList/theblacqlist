'use client'

import { Suspense, useActionState, useEffect, useRef, useState } from 'react'
import { useFormStatus } from 'react-dom'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Eye, EyeOff, Loader2, Mail } from 'lucide-react'

import { signUpAction } from '@/lib/actions/auth/signUp'
import { PASSWORD_MIN_LENGTH } from '@/lib/auth/password-policy'
import { PasswordChecklist } from '@/components/security/PasswordChecklist'
import { TurnstileWidget } from '@/components/security/TurnstileWidget'
import { ResendConfirmation } from '@/components/auth/ResendConfirmation'
import { nextImpliesOwner } from '@/lib/services/auth/signupResume'
import { cn } from '@/lib/utils'

// [Decision — founder, 2026-10-15: two choices, not six. Every non-supporter
// option already saved as dbRole 'owner'; the extra labels only made people stop
// and think. Old stored values (vendor, event_organizer, job_poster, sponsor)
// still normalize to owner in lib/auth/onboardingRole.ts.]
const ROLE_OPTIONS = [
  {
    value: 'supporter',
    dbRole: 'supporter',
    label: "I'm looking for businesses",
    description: 'Find and support Black-owned businesses',
  },
  {
    value: 'owner',
    dbRole: 'owner',
    label: 'I run a business, sell or host events',
    description: 'Claim or create your page on The BLACQList',
  },
] as const

type RoleValue = (typeof ROLE_OPTIONS)[number]['value']

function SubmitButton() {
  const { pending } = useFormStatus()
  return (
    <button
      type="submit"
      disabled={pending}
      aria-label={pending ? 'Creating account…' : 'Create account'}
      className="w-full h-11 rounded-full bg-brand-black text-white font-body font-bold text-sm hover:bg-charcoal transition-colors disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
    >
      {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
      {pending ? 'Creating account…' : 'Create Account'}
    </button>
  )
}

function SignUpContent() {
  const searchParams = useSearchParams()
  const next = searchParams.get('next') ?? ''

  const [state, action] = useActionState(signUpAction, null)
  const [showPassword, setShowPassword] = useState(false)
  // Ticket 370: someone sent here from a claim, add-business or dashboard page
  // is here for their business.
  const [selectedRole, setSelectedRole] = useState<RoleValue>(() =>
    nextImpliesOwner(next) ? 'owner' : 'supporter'
  )
  // CONTROLLED on purpose (debt ⑰). React 19 resets an uncontrolled
  // <form action={…}> once the action resolves, so an uncontrolled sign-up
  // form throws away the name and email every time the server rejects the
  // password — the single likeliest failure on this page, and one that lands
  // on the top of the signup funnel. The role radio below was already held in
  // state, which is why it alone used to survive. Keeping the password here
  // too lets the user edit the rejected value instead of retyping it; state
  // stays in the browser and nothing is echoed back through the action.
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const isSuccess = state && 'success' in state && state.success

  // Ticket 500: the success card is much shorter than the form, so on a phone
  // the page stayed scrolled to the footer and "Check Your Inbox" was above
  // the screen. Bring it into view, and move focus so it is read aloud.
  const successHeadingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (!isSuccess) return
    const heading = successHeadingRef.current
    heading?.focus({ preventScroll: true })
    heading?.scrollIntoView({ block: 'center', behavior: 'instant' })
  }, [isSuccess])

  const getFieldError = (field: string) =>
    state && 'error' in state && state.field === field ? state.error : null

  const generalError =
    state && 'error' in state && (!state.field || state.field === 'general') ? state.error : null

  const dbRole = ROLE_OPTIONS.find((r) => r.value === selectedRole)?.dbRole ?? 'supporter'

  if (isSuccess) {
    return (
      <div className="text-center py-4">
        <div className="w-14 h-14 rounded-full bg-amber-gold/10 flex items-center justify-center mx-auto mb-4">
          <Mail className="size-7 text-amber" aria-hidden="true" />
        </div>
        <h1
          ref={successHeadingRef}
          tabIndex={-1}
          className="font-headline text-[22px] text-brand-black mb-2 outline-none"
        >
          Check Your Inbox
        </h1>
        <p className="font-subhead text-sm text-charcoal leading-relaxed">
          We sent a verification link to{' '}
          <span className="font-semibold text-brand-black">
            {'email' in state ? state.email : 'your email'}
          </span>
          .
        </p>
        <p className="font-subhead text-sm text-charcoal-soft mt-2">
          Didn&apos;t receive it? Check your spam folder, or send it again.
        </p>
        <ResendConfirmation
          initialEmail={'email' in state ? state.email : ''}
          className="mt-6"
        />
        <p className="font-subhead text-xs text-charcoal-faint mt-6">
          Already verified?{' '}
          <Link
            href={next ? `/sign-in?next=${encodeURIComponent(next)}` : '/sign-in'}
            className="text-brand-black underline underline-offset-2 hover:text-charcoal"
          >
            Sign in
          </Link>
        </p>
      </div>
    )
  }

  return (
    <>
      <h1 className="font-headline text-[26px] text-brand-black mb-1">Create Your Account</h1>
      <p className="font-subhead text-sm text-charcoal mb-6">
        Join The BLACQList. It&apos;s free.
      </p>

      {generalError && (
        <div
          role="alert"
          className="mb-4 rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm font-subhead text-red-700"
        >
          {generalError}
        </div>
      )}

      <form action={action} noValidate className="flex flex-col gap-4">
        {next && <input type="hidden" name="next" value={next} />}
        <input type="hidden" name="role" value={dbRole} />
        <input type="hidden" name="onboardingIntent" value={selectedRole} />

        {/* Display name */}
        <div className="flex flex-col gap-1">
          <label
            htmlFor="displayName"
            className="font-subhead text-sm font-semibold text-brand-black"
          >
            Display Name <span aria-hidden="true">*</span>
          </label>
          <input
            id="displayName"
            name="displayName"
            type="text"
            autoComplete="name"
            required
            maxLength={100}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            aria-describedby={getFieldError('displayName') ? 'displayName-error' : undefined}
            aria-invalid={!!getFieldError('displayName')}
            className={cn(
              'h-11 rounded-lg border bg-white font-subhead text-sm text-brand-black px-3 placeholder:text-charcoal-faint focus:outline-none focus:ring-2 focus:ring-brand-black/20 focus:border-brand-black',
              getFieldError('displayName') ? 'border-red-400' : 'border-charcoal/30'
            )}
            placeholder="Your name"
          />
          {getFieldError('displayName') && (
            <p
              id="displayName-error"
              role="alert"
              className="text-xs font-subhead text-red-600 mt-0.5"
            >
              {getFieldError('displayName')}
            </p>
          )}
        </div>

        {/* Email */}
        <div className="flex flex-col gap-1">
          <label htmlFor="email" className="font-subhead text-sm font-semibold text-brand-black">
            Email Address <span aria-hidden="true">*</span>
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-describedby={getFieldError('email') ? 'email-error' : undefined}
            aria-invalid={!!getFieldError('email')}
            className={cn(
              'h-11 rounded-lg border bg-white font-subhead text-sm text-brand-black px-3 placeholder:text-charcoal-faint focus:outline-none focus:ring-2 focus:ring-brand-black/20 focus:border-brand-black',
              getFieldError('email') ? 'border-red-400' : 'border-charcoal/30'
            )}
            placeholder="you@example.com"
          />
          {getFieldError('email') && (
            <p id="email-error" role="alert" className="text-xs font-subhead text-red-600 mt-0.5">
              {getFieldError('email')}{' '}
              {getFieldError('email')?.includes('already registered') && (
                <Link
                  href={next ? `/sign-in?next=${encodeURIComponent(next)}` : '/sign-in'}
                  className="underline underline-offset-2"
                >
                  Sign In Instead
                </Link>
              )}
            </p>
          )}
        </div>

        {/* Password */}
        <div className="flex flex-col gap-1">
          <label htmlFor="password" className="font-subhead text-sm font-semibold text-brand-black">
            Password <span aria-hidden="true">*</span>
          </label>
          <div className="relative">
            <input
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              required
              minLength={PASSWORD_MIN_LENGTH}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-describedby={cn(
                'password-hint',
                getFieldError('password') ? 'password-error' : undefined
              )}
              aria-invalid={!!getFieldError('password')}
              className={cn(
                'w-full h-11 rounded-lg border bg-white font-subhead text-sm text-brand-black px-3 pr-11 placeholder:text-charcoal-faint focus:outline-none focus:ring-2 focus:ring-brand-black/20 focus:border-brand-black',
                getFieldError('password') ? 'border-red-400' : 'border-charcoal/30'
              )}
              placeholder={`Min. ${PASSWORD_MIN_LENGTH} characters`}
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
          {/* Live checklist replaces the static hint; same id keeps aria-describedby honest. */}
          <PasswordChecklist id="password-hint" password={password} className="mt-1" />
          {getFieldError('password') && (
            <p
              id="password-error"
              role="alert"
              className="text-xs font-subhead text-red-600 mt-0.5"
            >
              {getFieldError('password')}
            </p>
          )}
        </div>

        {/* Role selector */}
        <fieldset className="mt-1">
          <legend className="font-subhead text-sm font-semibold text-brand-black mb-2">
            I am joining as: <span aria-hidden="true">*</span>
          </legend>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {ROLE_OPTIONS.map((option) => {
              const isSelected = selectedRole === option.value
              return (
                <label
                  key={option.value}
                  className={cn(
                    'flex items-start gap-3 rounded-xl border p-3 cursor-pointer transition-colors',
                    isSelected
                      ? 'border-brand-black bg-pale-lavender ring-1 ring-brand-black'
                      : 'border-charcoal/20 hover:border-charcoal/40'
                  )}
                >
                  <input
                    type="radio"
                    name="_roleSelection"
                    value={option.value}
                    checked={isSelected}
                    onChange={() => setSelectedRole(option.value)}
                    className="mt-0.5 accent-brand-black shrink-0"
                  />
                  <span className="flex flex-col min-w-0">
                    <span className="font-subhead text-sm font-semibold text-brand-black leading-snug">
                      {option.label}
                    </span>
                    <span className="font-subhead text-xs text-charcoal-soft leading-snug mt-0.5">
                      {option.description}
                    </span>
                  </span>
                </label>
              )
            })}
          </div>
        </fieldset>

        {/* Terms */}
        <p className="text-xs font-subhead text-charcoal-soft mt-1 leading-relaxed">
          By creating an account you agree to our{' '}
          <Link
            href="/terms"
            className="text-charcoal underline underline-offset-2 hover:text-brand-black"
          >
            Terms of Service
          </Link>{' '}
          and{' '}
          <Link
            href="/privacy"
            className="text-charcoal underline underline-offset-2 hover:text-brand-black"
          >
            Privacy Policy
          </Link>
          .
        </p>

        <TurnstileWidget className="mt-1" resetKey={state} />

        <div className="mt-1">
          <SubmitButton />
        </div>
      </form>

      <p className="text-center text-sm font-subhead text-charcoal mt-6">
        Already have an account?{' '}
        <Link
          href={next ? `/sign-in?next=${encodeURIComponent(next)}` : '/sign-in'}
          className="inline-flex min-h-11 items-center font-semibold text-brand-black hover:underline underline-offset-2"
        >
          Sign in
        </Link>
      </p>
    </>
  )
}

export default function SignUpPage() {
  return (
    <Suspense>
      <SignUpContent />
    </Suspense>
  )
}
