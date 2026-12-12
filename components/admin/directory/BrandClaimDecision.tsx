'use client'

// Ticket 212: Approve, or Decline with a preset reason, for one brand claim.

import { useActionState, useState } from 'react'
import { Loader2 } from 'lucide-react'

import { reviewBrandClaimAction } from '@/lib/actions/marketplace/brandClaims'
import { DECLINE_REASONS } from '@/lib/marketplace/brandClaims'

export function BrandClaimDecision({ claimId, conflict }: { claimId: string; conflict: boolean }) {
  const [state, formAction, isPending] = useActionState(reviewBrandClaimAction, null)
  const [reason, setReason] = useState('')

  if (state?.ok) return <p className="font-subhead text-sm font-semibold text-charcoal">Saved.</p>

  return (
    <form action={formAction} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="claim_id" value={claimId} />
      <button
        type="submit"
        name="decision"
        value="approve"
        disabled={isPending || conflict}
        title={conflict ? 'This brand already has a different owner.' : undefined}
        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-black px-3 font-subhead text-xs font-semibold text-white hover:bg-charcoal disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {isPending && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
        Approve
      </button>
      <select
        name="reason"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        aria-label="Decline reason"
        className="h-9 rounded-lg border border-charcoal/20 bg-white px-2 font-body text-xs text-brand-black"
      >
        <option value="">Pick a Reason</option>
        {DECLINE_REASONS.map((r) => (
          <option key={r.value} value={r.value}>
            {r.label}
          </option>
        ))}
      </select>
      <button
        type="submit"
        name="decision"
        value="decline"
        disabled={isPending || !reason}
        className="inline-flex h-9 items-center rounded-lg border border-charcoal/20 px-3 font-subhead text-xs font-semibold text-brand-black hover:bg-[#f5f5f7] disabled:opacity-50 disabled:cursor-not-allowed"
      >
        Decline
      </button>
      {state && !state.ok && (
        <p role="alert" className="basis-full font-body text-xs text-red-600">
          {state.error}
        </p>
      )}
    </form>
  )
}
