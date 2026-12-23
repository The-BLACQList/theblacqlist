'use client'

// Ticket 212: Approve, or Decline with a preset reason, for one brand claim.

import { useActionState, useId, useState } from 'react'
import { Loader2 } from 'lucide-react'

import {
  KIT_APPROVE,
  KIT_DANGER,
  KIT_ERROR,
  KIT_FIELD,
  KIT_WORDS,
} from '@/components/admin/refresh/buttons'
import { KIT_SLOT, FieldLabel } from '@/components/admin/refresh/form'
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
      <p role="status" className={`font-subhead font-semibold ${KIT_WORDS}`}>
        Saved.
      </p>
    )

  return (
    <form
      action={formAction}
      className="flex flex-wrap items-end gap-3"
    >
      <input type="hidden" name="claim_id" value={claimId} />
      <button
        type="submit"
        name="decision"
        value="approve"
        disabled={isPending || conflict}
        title={conflict ? 'This brand already has a different owner.' : undefined}
        className={`font-subhead disabled:cursor-not-allowed ${KIT_APPROVE}`}
      >
        {isPending && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
        Approve
        <span className="sr-only">, {brand}</span>
      </button>
      <div className={KIT_SLOT}>
        <FieldLabel htmlFor={reasonId}>Decline Reason</FieldLabel>
        <select
          id={reasonId}
          name="reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          aria-label={`Decline reason, ${brand}`}
          className={`border font-body h-auto max-w-full ${KIT_FIELD}`}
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
        className={`font-subhead disabled:cursor-not-allowed ${KIT_DANGER}`}
      >
        Decline
        <span className="sr-only">, {brand}</span>
      </button>
      {state && !state.ok && (
        <p role="alert" className={`basis-full ${KIT_ERROR}`}>
          {state.error}
        </p>
      )}
    </form>
  )
}
