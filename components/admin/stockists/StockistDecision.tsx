'use client'

// Ticket 213: Approve or Decline one stockist row. A reported row that is
// already showing can only be declined (taken down) here; the brand clears a
// report with Still There.

import { useActionState } from 'react'
import { Loader2 } from 'lucide-react'

import { KIT_APPROVE, KIT_DANGER, KIT_ERROR, KIT_WORDS } from '@/components/admin/refresh/buttons'
import { reviewStockistAction, type StockistState } from '@/lib/actions/marketplace/stockists'

export function StockistDecision({
  stockistId,
  canApprove,
  item,
}: {
  stockistId: string
  canApprove: boolean
  /** The store and product, read after the button's words. */
  item: string
}) {
  const [state, formAction, isPending] = useActionState<StockistState, FormData>(
    reviewStockistAction,
    null
  )

  if (state?.ok)
    return (
      <p role="status" className={`font-subhead font-semibold ${KIT_WORDS}`}>
        Saved.
      </p>
    )

  return (
    <form action={formAction} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="stockist_id" value={stockistId} />
      {canApprove && (
        <button
          type="submit"
          name="decision"
          value="approve"
          disabled={isPending}
          className={`font-subhead ${KIT_APPROVE}`}
        >
          {isPending && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
          Approve
          <span className="sr-only">, {item}</span>
        </button>
      )}
      <button
        type="submit"
        name="decision"
        value="decline"
        disabled={isPending}
        className={`font-subhead ${KIT_DANGER}`}
      >
        {canApprove ? 'Decline' : 'Take Down'}
        <span className="sr-only">, {item}</span>
      </button>
      {state && !state.ok && (
        <p role="alert" className={`basis-full ${KIT_ERROR}`}>
          {state.error}
        </p>
      )}
    </form>
  )
}
