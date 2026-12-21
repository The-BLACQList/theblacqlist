'use client'

import { useActionState } from 'react'
import { Loader2 } from 'lucide-react'
import { withdrawClaimAction } from '@/lib/actions/claims/withdrawClaim'
import { actionName, FOCUS_RING } from '@/components/account/refresh/look'

interface Props {
  claimId: string
  /**
   * Ticket 419: the Signed-In Refresh look, a 44px Secondary in the Danger
   * outline (N3), named for its page (A5). Off, today's look is unchanged.
   */
  newLook?: boolean
  /** The page the claim is for, so the button's name says which. */
  itemName?: string
}

const NEW_BUTTON = `inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-[#9E2A2A] bg-white px-5 font-subhead text-base font-semibold text-[#9E2A2A] transition-colors hover:bg-[#F7E4E4] disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`
const OLD_BUTTON =
  'inline-flex items-center gap-1.5 font-subhead text-xs font-semibold text-charcoal-soft hover:text-red-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors'

export function ClaimWithdrawButton({ claimId, newLook = false, itemName = '' }: Props) {
  const [state, formAction, isPending] = useActionState(withdrawClaimAction, null)

  if (state && 'success' in state) {
    return (
      <span className={newLook ? 'font-subhead text-sm text-charcoal' : 'font-subhead text-xs text-charcoal-soft'}>
        Withdrawn
      </span>
    )
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    if (!window.confirm('Are you sure you want to withdraw this claim? This cannot be undone.')) {
      e.preventDefault()
    }
  }

  return (
    <div className="space-y-1">
      <form action={formAction} onSubmit={handleSubmit}>
        <input type="hidden" name="claim_id" value={claimId} />
        <button
          type="submit"
          disabled={isPending}
          aria-label={newLook && itemName ? actionName(isPending ? 'Withdrawing…' : 'Withdraw Claim', itemName) : undefined}
          className={newLook ? NEW_BUTTON : OLD_BUTTON}
        >
          {isPending && <Loader2 className={newLook ? 'size-4 animate-spin' : 'size-3 animate-spin'} aria-hidden="true" />}
          {isPending ? 'Withdrawing…' : 'Withdraw Claim'}
        </button>
      </form>
      {state && 'error' in state && (
        <p role="alert" className={newLook ? 'font-body text-sm text-[#9E2A2A]' : 'font-body text-xs text-red-600'}>
          {state.error}
        </p>
      )}
    </div>
  )
}
