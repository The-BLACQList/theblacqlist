'use client'

import { useState, useTransition } from 'react'
import { createPortalSession } from '@/lib/actions/billing/createPortalSession'
import { BTN_PRIMARY, BTN_SECONDARY } from '@/components/signed-in/member/look'

interface Props {
  /** Button text. The dashboard plan strip says "Update Card" when a payment failed (ticket 237). */
  label?: string
  /** Ticket 422: the kit button, only while FEATURE_SIGNED_IN_REFRESH is on. */
  variant?: 'primary' | 'secondary'
}

export function ManageSubscriptionButton({ label = 'Manage Subscription', variant }: Props) {
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function handleClick() {
    setError(null)
    startTransition(async () => {
      const result = await createPortalSession()
      if (result.ok) {
        window.location.href = result.url
      } else {
        setError(result.message)
      }
    })
  }

  return (
    <div>
      <button
        onClick={handleClick}
        disabled={isPending}
        className={
          variant
            ? `${variant === 'primary' ? BTN_PRIMARY : BTN_SECONDARY} disabled:cursor-not-allowed disabled:opacity-60`
            : 'inline-flex items-center rounded-full border border-brand-black bg-white px-5 py-2 font-body font-bold text-sm text-brand-black transition-colors hover:bg-brand-black hover:text-white disabled:opacity-60 disabled:cursor-not-allowed min-h-[44px]'
        }
      >
        {isPending ? 'Opening…' : label}
      </button>
      {error && (
        <p role="alert" className={variant ? 'mt-2 font-body text-base text-[#9E2A2A]' : 'mt-2 font-body text-sm text-red-600'}>
          {error}
        </p>
      )}
    </div>
  )
}
