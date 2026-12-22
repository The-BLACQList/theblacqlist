'use client'

import { useActionState } from 'react'
import { actionName } from '@/components/account/refresh/look'
import { NEW_DANGER, NEW_ERROR } from '@/components/admin/refresh/buttons'
import { removeReportedPhotoAction } from '@/lib/actions/admin/removeReportedPhoto'

/** Remove Photo on a photo report (ticket 300). Asks once before it deletes. */
export function RemoveReportedPhotoAction({ queueId, name }: { queueId: string; name?: string }) {
  const [state, dispatch, pending] = useActionState(removeReportedPhotoAction, null)
  const error = (state as { error?: string } | null)?.error
  return (
    <form
      action={dispatch}
      onSubmit={(e) => {
        if (!window.confirm('Remove this photo from the page? This cannot be undone.'))
          e.preventDefault()
      }}
      className="flex items-center gap-2"
    >
      {error && (
        <p role="alert" className={`font-body text-xs text-red-600 ${NEW_ERROR}`}>
          {error}
        </p>
      )}
      <input type="hidden" name="queue_id" value={queueId} />
      <button
        type="submit"
        disabled={pending}
        aria-label={name && actionName('Remove Photo', name)}
        className={`font-subhead text-xs font-semibold text-red-700 hover:text-red-900 disabled:opacity-50 ${NEW_DANGER}`}
      >
        Remove Photo
      </button>
    </form>
  )
}
