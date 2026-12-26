'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { CircleAlert, Loader2 } from 'lucide-react'

import { Field, fieldClass } from '@/components/signed-in/kit/FormSection'
import { submitKeeping } from '@/components/signed-in/kit/submitKeeping'
import { addReviewUpdateAction } from '@/lib/actions/reviews/addReviewUpdate'
import { UPDATE_MAX_LENGTH } from '@/lib/reviews/updateRules'

import { BTN_PRIMARY, BTN_SECONDARY } from './look'

/**
 * Ticket 478: the update form. After "Not Published" it opens with the
 * member's own words still in it, and why it wasn't published above them.
 */
export function AddUpdateForm({
  reviewId,
  savedBody,
  reason,
}: {
  reviewId: string
  savedBody: string
  reason: string | null
}) {
  const [body, setBody] = useState(savedBody)
  const [state, action, pending] = useActionState(addReviewUpdateAction, null)
  const fieldError = state?.field === 'body' ? state.error : undefined

  return (
    <form action={action} onSubmit={submitKeeping(action)} className="grid gap-5">
      <input type="hidden" name="review_id" value={reviewId} />
      {reason && (
        <p className="break-words font-body text-base text-ink">
          <span className="font-semibold">Why It Wasn’t Published:</span> {reason}
        </p>
      )}
      <div className="grid gap-1.5">
        <Field
          id="update-body"
          label="What Changed?"
          hint="Say what is different since your first review."
          error={fieldError}
        >
          {(props) => (
            <textarea
              {...props}
              name="body"
              rows={6}
              required
              maxLength={UPDATE_MAX_LENGTH}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className={fieldClass(Boolean(fieldError), true)}
            />
          )}
        </Field>
        <p className="font-subhead text-sm text-charcoal" data-testid="update-count">
          {body.length.toLocaleString('en-US')} of {UPDATE_MAX_LENGTH.toLocaleString('en-US')}
        </p>
      </div>
      <p className="font-body text-base text-charcoal">
        You can add one update to a review. Your first review and stars stay as they are. We check updates before they
        go live.
      </p>
      {state && !fieldError && (
        <p role="alert" className="flex items-start gap-2 font-subhead text-base text-[#9E2A2A]">
          <CircleAlert className="mt-1 size-4 shrink-0" aria-hidden="true" />
          {state.error}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={pending} className={`${BTN_PRIMARY} disabled:opacity-60`}>
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          Send Update
        </button>
        <Link href="/account/reviews" className={BTN_SECONDARY}>
          Cancel
        </Link>
      </div>
    </form>
  )
}
