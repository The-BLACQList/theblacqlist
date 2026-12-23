'use client'

import { useActionState } from 'react'
import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import {
  KIT_APPROVE,
  KIT_DANGER,
  KIT_ERROR,
  KIT_FIELD,
  KIT_LABEL,
} from '@/components/admin/refresh/buttons'
import { updateVerificationStatusAction } from '@/lib/actions/admin/updateVerificationStatus'

interface Props {
  listingId: string
}

export function VerificationDecisionForm({ listingId }: Props) {
  const [state, dispatch, isPending] = useActionState(updateVerificationStatusAction, null)
  const router = useRouter()

  useEffect(() => {
    if (state && 'success' in state && state.success) {
      router.push('/admin/verification')
    }
  }, [state, router])

  const error = state && 'error' in state ? state.error : null

  return (
    <form action={dispatch} className="space-y-4">
      <input type="hidden" name="listing_id" value={listingId} />

      <div>
        <label htmlFor="ver-notes" className={`block font-subhead mb-1.5 ${KIT_LABEL}`}>
          Admin Notes{' '}
          <span className="font-normal text-charcoal inline">· Optional</span>
        </label>
        <textarea
          id="ver-notes"
          name="notes"
          rows={3}
          placeholder="Document your decision or any issues found…"
          className={`w-full border font-body focus:outline-none focus:ring-2 focus:ring-amber-gold/40 resize-none placeholder:text-transparent ${KIT_FIELD}`}
        />
      </div>

      {error && (
        <p className={`${KIT_ERROR}`} role="alert">
          {error}
        </p>
      )}

      <div className="flex gap-3 flex-wrap">
        <button
          type="submit"
          name="decision"
          value="verified"
          disabled={isPending}
          className={`font-subhead transition-colors flex-none ${KIT_APPROVE}`}
        >
          {isPending ? 'Saving…' : 'Approve Verification'}
        </button>
        <button
          type="submit"
          name="decision"
          value="rejected"
          disabled={isPending}
          className={`font-subhead transition-colors flex-none ${KIT_DANGER}`}
        >
          {isPending ? 'Saving…' : 'Reject'}
        </button>
      </div>
    </form>
  )
}
