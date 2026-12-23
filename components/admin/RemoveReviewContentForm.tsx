'use client'

import { useActionState } from 'react'
import { Loader2 } from 'lucide-react'
import { KIT_DANGER, KIT_ERROR, KIT_FIELD, KIT_LABEL } from '@/components/admin/refresh/buttons'
import { removeOwnerReplyAction, removeReviewAction } from '@/lib/actions/admin/removeReviewContent'

/**
 * Ticket 303. Take down one published review, or one owner reply, with a note.
 * The account itself is not touched; Restrict or Ban lives on the user page.
 */
export function RemoveReviewContentForm({
  reviewId,
  target,
  queueId = null,
}: {
  reviewId: string
  target: 'review' | 'reply'
  queueId?: string | null
}) {
  const [state, formAction, pending] = useActionState(
    target === 'reply' ? removeOwnerReplyAction : removeReviewAction,
    null
  )
  const label = target === 'reply' ? 'Remove Reply' : 'Remove Review'
  const noteId = `remove-${target}-note-${reviewId}${queueId ? `-${queueId}` : ''}`

  if (state && 'success' in state) {
    return (
      <p role="status" className="font-body text-base text-ink">
        {target === 'reply' ? 'Reply removed.' : 'Review removed.'}
      </p>
    )
  }

  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="review_id" value={reviewId} />
      {queueId && <input type="hidden" name="queue_id" value={queueId} />}
      <label htmlFor={noteId} className={`block font-subhead ${KIT_LABEL}`}>
        Why
      </label>
      <p id={`${noteId}-hint`} className="font-subhead text-sm text-charcoal block">
        Only admins see this.
      </p>
      <textarea
        id={noteId}
        name="note"
        required
        rows={2}
        maxLength={500}
        aria-describedby={`${noteId}-hint`}
        className={`w-full border font-body focus:outline-none focus:ring-2 focus:ring-amber-gold/40 resize-y ${KIT_FIELD}`}
      />
      {state && 'error' in state && (
        <p role="alert" className={`${KIT_ERROR}`}>
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className={`font-subhead ${KIT_DANGER}`}>
        {pending && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
        {label}
      </button>
    </form>
  )
}
