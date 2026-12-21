'use client'

import { useState, useTransition } from 'react'
import { cn } from '@/lib/utils'
import type { BillingCycle } from '@/lib/stripe/plans'
import { BTN_PRIMARY, BTN_SECONDARY } from '@/components/signed-in/member/look'

interface Props {
  planSlug: string
  listingId: string
  label: string
  highlighted: boolean
  billingCycle: BillingCycle
  /** Ticket 422: the kit button, only while FEATURE_SIGNED_IN_REFRESH is on. */
  variant?: 'primary' | 'secondary'
}

export function CheckoutButton({ planSlug, listingId, label, highlighted, billingCycle, variant }: Props) {
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function handleClick() {
    setError(null)
    startTransition(async () => {
      try {
        const res = await fetch('/api/stripe/create-checkout-session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ planSlug, listingId, billingCycle }),
        })
        const json = await res.json()
        if (!res.ok) {
          setError(json.error ?? 'Something went wrong. Please try again.')
          return
        }
        if (json.url) {
          window.location.href = json.url
        }
      } catch {
        setError('Network error. Please try again.')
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
            ? cn(variant === 'primary' ? BTN_PRIMARY : BTN_SECONDARY, 'w-full', isPending && 'cursor-not-allowed opacity-60')
            : cn(
                'w-full h-10 rounded-full font-body font-bold text-sm transition-colors',
                highlighted
                  ? 'bg-amber-gold text-brand-black hover:bg-light-gold'
                  : 'bg-brand-black text-white hover:bg-charcoal',
                isPending && 'opacity-60 cursor-not-allowed'
              )
        }
      >
        {isPending ? 'Redirecting…' : label}
      </button>
      {error && (
        <p role="alert" className={variant ? 'mt-2 font-body text-base text-[#9E2A2A]' : 'mt-2 font-body text-sm text-red-600'}>
          {error}
        </p>
      )}
    </div>
  )
}
