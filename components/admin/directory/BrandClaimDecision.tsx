'use client'

// Ticket 212: Approve, or Decline with a preset reason, for one brand claim.

import { useActionState, useId, useState } from 'react'
import { Loader2 } from 'lucide-react'

import {
  NEW_APPROVE,
  NEW_DANGER,
  NEW_ERROR,
  NEW_FIELD,
  NEW_WORDS,
} from '@/components/admin/refresh/buttons'
import { NEW_SLOT, NewLabel } from '@/components/admin/refresh/form'
import { reviewBrandClaimAction } from '@/lib/actions/marketplace/brandClaims'
import { DECLINE_REASONS } from '@/lib/marketplace/brandClaims'

export function BrandClaimDecision({
  claimId,
  conflict,
  brand,
}: {
  claimId: string
  conflict: boolean
  /** The brand, read after the button's words. */
  brand: string
}) {
  const [state, formAction, isPending] = useActionState(reviewBrandClaimAction, null)
  const [reason, setReason] = useState('')
  const reasonId = useId()

  if (state?.ok)
    return (
      <p role="status" className={`font-subhead text-sm font-semibold text-charcoal ${NEW_WORDS}`}>
        Saved.
      </p>
    )

  return (
    <form
      action={formAction}
      className="flex flex-wrap items-center gap-2 look-new:items-end look-new:gap-3"
    >
      <input type="hidden" name="claim_id" value={claimId} />
      <button
        type="submit"
        name="decision"
        value="approve"
        disabled={isPending || conflict}
        title={conflict ? 'This brand already has a different owner.' : undefined}
        className={`inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-black px-3 font-subhead text-xs font-semibold text-white hover:bg-charcoal disabled:opacity-50 disabled:cursor-not-allowed ${NEW_APPROVE}`}
      >
        {isPending && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
        Approve
        <span className="sr-only hidden look-new:inline">, {brand}</span>
      </button>
      <div className={NEW_SLOT}>
        <NewLabel htmlFor={reasonId}>Decline Reason</NewLabel>
        <select
          id={reasonId}
          name="reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          aria-label={`Decline reason, ${brand}`}
          className={`h-9 rounded-lg border border-charcoal/20 bg-white px-2 font-body text-xs text-brand-black look-new:h-auto look-new:max-w-full ${NEW_FIELD}`}
        >
          <option value="">Pick a Reason</option>
          {DECLINE_REASONS.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>
      </div>
      <button
        type="submit"
        name="decision"
        value="decline"
        disabled={isPending || !reason}
        className={`inline-flex h-9 items-center rounded-lg border border-charcoal/20 px-3 font-subhead text-xs font-semibold text-brand-black hover:bg-[#f5f5f7] disabled:opacity-50 disabled:cursor-not-allowed ${NEW_DANGER}`}
      >
        Decline
        <span className="sr-only hidden look-new:inline">, {brand}</span>
      </button>
      {state && !state.ok && (
        <p role="alert" className={`basis-full font-body text-xs text-red-600 ${NEW_ERROR}`}>
          {state.error}
        </p>
      )}
    </form>
  )
}
