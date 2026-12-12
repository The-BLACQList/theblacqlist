'use client'

// Ticket 213: Approve or Decline one stockist row. A reported row that is
// already showing can only be declined (taken down) here; the brand clears a
// report with Still There.

import { useActionState } from 'react'
import { Loader2 } from 'lucide-react'

import { reviewStockistAction, type StockistState } from '@/lib/actions/marketplace/stockists'

export function StockistDecision({ stockistId, canApprove }: { stockistId: string; canApprove: boolean }) {
  const [state, formAction, isPending] = useActionState<StockistState, FormData>(reviewStockistAction, null)

  if (state?.ok) return <p className="font-subhead text-sm font-semibold text-charcoal">Saved.</p>

  return (
    <form action={formAction} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="stockist_id" value={stockistId} />
      {canApprove && (
        <button
          type="submit"
          name="decision"
          value="approve"
          disabled={isPending}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-black px-3 font-subhead text-xs font-semibold text-white hover:bg-charcoal disabled:opacity-50"
        >
          {isPending && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
          Approve
        </button>
      )}
      <button
        type="submit"
        name="decision"
        value="decline"
        disabled={isPending}
        className="inline-flex h-9 items-center rounded-lg border border-charcoal/20 px-3 font-subhead text-xs font-semibold text-brand-black hover:bg-[#f5f5f7] disabled:opacity-50"
      >
        {canApprove ? 'Decline' : 'Take Down'}
      </button>
      {state && !state.ok && (
        <p role="alert" className="basis-full font-body text-xs text-red-600">
          {state.error}
        </p>
      )}
    </form>
  )
}
