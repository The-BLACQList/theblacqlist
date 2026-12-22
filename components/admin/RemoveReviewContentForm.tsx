'use client'

import { useActionState } from 'react'
import { Loader2 } from 'lucide-react'
import { NEW_DANGER, NEW_ERROR, NEW_FIELD, NEW_LABEL } from '@/components/admin/refresh/buttons'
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
      <p
        role="status"
        className="font-body text-sm text-green-700 look-new:text-base look-new:text-ink"
      >
        {target === 'reply' ? 'Reply removed.' : 'Review removed.'}
      </p>
    )
  }

  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="review_id" value={reviewId} />
      {queueId && <input type="hidden" name="queue_id" value={queueId} />}
      <label
        htmlFor={noteId}
        className={`block font-subhead text-xs font-semibold text-charcoal-soft ${NEW_LABEL}`}
      >
        Why <span className="look-new:hidden">(Admins Only)</span>
      </label>
      <p id={`${noteId}-hint`} className="hidden font-subhead text-sm text-charcoal look-new:block">
        Only admins see this.
      </p>
      <textarea
        id={noteId}
        name="note"
        required
        rows={2}
        maxLength={500}
        aria-describedby={`${noteId}-hint`}
        className={`w-full rounded-lg border border-charcoal/15 bg-white px-3 py-2 font-body text-sm text-brand-black focus:outline-none focus:ring-2 focus:ring-amber-gold/40 resize-y ${NEW_FIELD}`}
      />
      {state && 'error' in state && (
        <p role="alert" className={`font-body text-xs text-red-700 ${NEW_ERROR}`}>
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className={`inline-flex items-center gap-2 h-9 px-4 rounded-full bg-red-700 text-white font-subhead font-bold text-xs hover:bg-red-800 disabled:opacity-50 ${NEW_DANGER}`}
      >
        {pending && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
        {label}
      </button>
    </form>
  )
}
