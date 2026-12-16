'use client'

import { useActionState, useState } from 'react'
import { useFormStatus } from 'react-dom'
import { Loader2 } from 'lucide-react'

import { resendConfirmationAction } from '@/lib/actions/auth/resendConfirmation'
import { RESEND_SENT_MESSAGE } from '@/lib/auth/resend-confirmation'
import { TurnstileWidget } from '@/components/security/TurnstileWidget'
import { cn } from '@/lib/utils'

function ResendButton() {
  const { pending } = useFormStatus()
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex w-full h-11 items-center justify-center gap-2 rounded-full border border-brand-black font-body font-bold text-sm text-brand-black hover:bg-pale-lavender/40 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
    >
      {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
      {pending ? 'Sending…' : 'Resend Confirmation Email'}
    </button>
  )
}

/**
 * Ticket 370: a way to get a new confirm link without starting over. Shown on
 * the sign-up "Check Your Inbox" screen and on /verify-email.
 */
export function ResendConfirmation({
  initialEmail = '',
  className,
}: {
  initialEmail?: string
  className?: string
}) {
  const [state, action] = useActionState(resendConfirmationAction, null)
  const [email, setEmail] = useState(initialEmail)

  return (
    <form action={action} noValidate className={cn('flex flex-col gap-3 text-left', className)}>
      <div className="flex flex-col gap-1">
        <label
          htmlFor="resend-email"
          className="font-subhead text-sm font-semibold text-brand-black"
        >
          Email Address
        </label>
        <input
          id="resend-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="h-11 rounded-lg border border-charcoal/30 bg-white font-subhead text-sm text-brand-black px-3 placeholder:text-charcoal-faint focus:outline-none focus:ring-2 focus:ring-brand-black/20 focus:border-brand-black"
          placeholder="you@example.com"
        />
      </div>
      <TurnstileWidget resetKey={state} />
      <ResendButton />
      {state && 'ok' in state && (
        <p role="status" className="font-subhead text-sm text-green-700">
          {RESEND_SENT_MESSAGE}
        </p>
      )}
      {state && 'error' in state && (
        <p role="alert" className="font-subhead text-sm text-red-600">
          {state.error}
        </p>
      )}
    </form>
  )
}
