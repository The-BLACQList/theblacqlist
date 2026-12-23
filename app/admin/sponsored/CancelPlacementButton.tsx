'use client'

import { useActionState, useState } from 'react'
import { cancelSponsoredPlacement } from '@/lib/actions/admin/cancelSponsoredPlacement'
import type { CancelSponsoredPlacementState } from '@/lib/actions/admin/cancelSponsoredPlacement'

const initial: CancelSponsoredPlacementState = {}

/**
 * Ends a placement early. Two-step by design: cancelling stops delivery for
 * something a sponsor paid for, and there is no undo — the action refuses to
 * act on a placement that is no longer active or scheduled.
 */
export function CancelPlacementButton({
  id,
  listingName,
}: {
  id: string
  listingName: string
}) {
  const [state, action, pending] = useActionState(cancelSponsoredPlacement, initial)
  const [confirming, setConfirming] = useState(false)

  if (state.error) {
    return (
      <span className="font-body text-xs text-red-700" role="alert">
        {state.error}
      </span>
    )
  }

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="font-semibold underline underline-offset-2 hover:text-red-700 transition-colors min-h-11 min-w-11 font-subhead text-sm text-charcoal"
      >
        Cancel
      </button>
    )
  }

  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        disabled={pending}
        className="underline underline-offset-2 disabled:opacity-50 min-h-11 font-subhead text-sm font-semibold text-[#9E2A2A]"
      >
        {pending ? 'Ending…' : `End ${listingName}?`}
      </button>
      <button
        type="button"
        onClick={() => setConfirming(false)}
        className="hover:text-brand-black transition-colors min-h-11 min-w-11 font-subhead text-sm text-charcoal"
      >
        Keep
      </button>
    </form>
  )
}
