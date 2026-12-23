'use client'

import { useActionState, useState } from 'react'
import { inviteTesterAction, endTesterEnrollmentAction } from '@/lib/actions/admin/manageTesterTour'
import {
  KIT_ALERT,
  KIT_APPROVE,
  KIT_BOX,
  KIT_DANGER,
  KIT_ERROR,
  KIT_FIELD,
  KIT_LABEL,
  KIT_SECONDARY,
  KIT_WORDS,
} from '@/components/admin/refresh/buttons'
import { KIT_HINT, KIT_NO_EXAMPLE } from '@/components/admin/refresh/form'

export function InviteTesterForm() {
  const [state, dispatch, pending] = useActionState(inviteTesterAction, null)

  const error = state !== null && 'error' in state ? state.error : null
  const succeeded = state !== null && 'success' in state && state.success

  return (
    <form action={dispatch} className="space-y-3">
      <div>
        <label htmlFor="invite-listing" className={`block font-subhead ${KIT_LABEL}`}>
          Listing ID or Slug
        </label>
        <p className={`mt-0.5 ${KIT_HINT}`}>
          The listing&rsquo;s owner becomes the tester, and their free month lands on their own
          listing. Example: harlem-coffee-co, or the listing ID.
        </p>
        <input
          id="invite-listing"
          name="listing"
          type="text"
          required
          placeholder="e.g. harlem-coffee-co or a UUID"
          className={`mt-1.5 w-full max-w-md border font-body focus:outline-none focus:ring-2 focus:ring-amber-gold/40 ${KIT_FIELD} ${KIT_NO_EXAMPLE}`}
        />
      </div>
      {error && (
        <p role="alert" className={`${KIT_ERROR}`}>
          {error}
        </p>
      )}
      {succeeded && (
        <p role="status" className={`font-body ${KIT_WORDS}`}>
          Enrolled. The tester sees the tour rail on their next signed-in page view while the tour
          flag is on.
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className={`font-subhead transition-colors ${KIT_APPROVE}`}
      >
        {pending ? 'Inviting…' : 'Invite Tester'}
      </button>
    </form>
  )
}

/**
 * End a tester. Ending frees their spot under the cap and keeps their answers,
 * but an owner's unclaimed free month closes for good, so it always asks first
 * and says so when it applies (ticket 137).
 */
export function EndEnrollmentButton({
  enrollmentId,
  testerLabel,
  warning,
}: {
  enrollmentId: string
  testerLabel: string
  warning: string | null
}) {
  const [state, dispatch, pending] = useActionState(endTesterEnrollmentAction, null)
  const [confirming, setConfirming] = useState(false)

  const error = state !== null && 'error' in state ? state.error : null

  if (!confirming) {
    return (
      <div className="w-full space-y-3">
        {warning && <p className={`font-body ${KIT_BOX} ${KIT_WORDS}`}>{warning}</p>}
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className={`font-subhead ${KIT_DANGER}`}
        >
          End and Free This Spot
        </button>
      </div>
    )
  }

  return (
    <div role="group" aria-label={`End ${testerLabel}`} className={`w-full space-y-2 ${KIT_ALERT}`}>
      <p className={`font-subhead font-semibold ${KIT_WORDS}`}>
        End {testerLabel}? Their spot opens up and their answers stay.
      </p>
      {warning && <p className={`font-body ${KIT_WORDS}`}>{warning}</p>}
      {error && (
        <p role="alert" className={`font-body ${KIT_WORDS}`}>
          {error}
        </p>
      )}
      <form action={dispatch} className="flex flex-wrap gap-2">
        <input type="hidden" name="enrollment_id" value={enrollmentId} />
        <button
          type="button"
          onClick={() => setConfirming(false)}
          disabled={pending}
          className={`font-subhead hover:border-charcoal/40 ${KIT_SECONDARY}`}
        >
          Keep Them
        </button>
        <button type="submit" disabled={pending} className={`font-subhead ${KIT_DANGER}`}>
          {pending ? 'Ending…' : <>Yes, End {testerLabel}</>}
        </button>
      </form>
    </div>
  )
}
