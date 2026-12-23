'use client'

import { useActionState } from 'react'
import { Loader2 } from 'lucide-react'
import { withdrawClaimAction } from '@/lib/actions/claims/withdrawClaim'
import { actionName, FOCUS_RING } from '@/components/account/refresh/look'

interface Props {
  claimId: string
  /** The page the claim is for, so the button's name says which. */
  itemName?: string
}

const NEW_BUTTON = `inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-[#9E2A2A] bg-white px-5 font-subhead text-base font-semibold text-[#9E2A2A] transition-colors hover:bg-[#F7E4E4] disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`

export function ClaimWithdrawButton({ claimId, itemName = '' }: Props) {
  const [state, formAction, isPending] = useActionState(withdrawClaimAction, null)

  if (state && 'success' in state) {
    return (
      <span className="font-subhead text-sm text-charcoal">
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
          aria-label={itemName ? actionName(isPending ? 'Withdrawing…' : 'Withdraw Claim', itemName) : undefined}
          className={NEW_BUTTON}
        >
          {isPending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          {isPending ? 'Withdrawing…' : 'Withdraw Claim'}
        </button>
      </form>
      {state && 'error' in state && (
        <p role="alert" className="font-body text-sm text-[#9E2A2A]">
          {state.error}
        </p>
      )}
    </div>
  )
}
