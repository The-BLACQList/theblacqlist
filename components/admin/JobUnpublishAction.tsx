'use client'

// Ticket 235: the admin's Unpublish button for a live job. Two steps, like
// Reject in EntityApprovalActions: the first click opens a small form with an
// optional note, and only Confirm takes the job down.

import { useActionState, useState } from 'react'
import { Loader2, CheckCircle, AlertCircle } from 'lucide-react'
import {
  KIT_ALERT,
  KIT_BOX,
  KIT_DANGER,
  KIT_FIELD,
  KIT_LABEL,
  KIT_OPEN_FORM,
  KIT_SECONDARY,
  KIT_WORDS,
} from '@/components/admin/refresh/buttons'
import { unpublishJobAction } from '@/lib/actions/admin/unpublishJob'

interface Props {
  listingId: string
  listingName: string
}

export function JobUnpublishAction({ listingId, listingName }: Props) {
  const [state, action, isPending] = useActionState(unpublishJobAction, null)
  const [confirming, setConfirming] = useState(false)

  if (state && 'success' in state) {
    return (
      <div role="status" className={`flex items-center gap-2 ${KIT_BOX}`}>
        <CheckCircle className="size-4 shrink-0 text-ink" aria-hidden="true" />
        <p className={`font-subhead font-semibold ${KIT_WORDS}`}>
          {listingName} is off the job board.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <p className="font-body text-base text-charcoal">
        This job is live. Unpublishing takes it off the job board and its page. The owner can&apos;t
        put it back up; they see &ldquo;Taken Down&rdquo; with the support address. Any refund is
        done in Stripe.
      </p>

      {state && 'error' in state && (
        <div role="alert" className={`flex items-center gap-2 ${KIT_ALERT}`}>
          <AlertCircle className="size-4 text-red-600 shrink-0" aria-hidden="true" />
          <p className={`font-body ${KIT_WORDS}`}>{state.error}</p>
        </div>
      )}

      {!confirming ? (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className={`w-full font-subhead transition-colors ${KIT_DANGER}`}
        >
          Unpublish Job
        </button>
      ) : (
        <form action={action} className={`space-y-3 border-red-200 ${KIT_OPEN_FORM}`}>
          <input type="hidden" name="listing_id" value={listingId} />
          <div>
            <label htmlFor="unpublish-note" className={`block font-subhead mb-1 ${KIT_LABEL}`}>
              Note for the Record{' '}
              <span className="font-normal text-charcoal inline">· Optional</span>
            </label>
            <p id="unpublish-note-hint" className="font-subhead text-sm text-charcoal mb-2 block">
              Why it came down. Only admins see this.
            </p>
            <textarea
              id="unpublish-note"
              aria-describedby="unpublish-note-hint"
              name="note"
              rows={3}
              maxLength={500}
              placeholder="Why it came down. Only admins see this."
              className={`w-full border font-body focus:outline-none focus:ring-2 focus:ring-red-400/40 resize-none placeholder:text-transparent ${KIT_FIELD}`}
            />
          </div>
          <div className="flex gap-2 flex-wrap">
            <button
              type="submit"
              disabled={isPending}
              className={`flex-1 disabled:cursor-not-allowed font-subhead transition-colors ${KIT_DANGER}`}
            >
              {isPending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              {isPending ? 'Unpublishing…' : 'Confirm Unpublish'}
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              disabled={isPending}
              className={`font-subhead transition-colors ${KIT_SECONDARY}`}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
