'use client'

import { useActionState } from 'react'
import { removeReportedPhotoAction } from '@/lib/actions/admin/removeReportedPhoto'

/** Remove Photo on a photo report (ticket 300). Asks once before it deletes. */
export function RemoveReportedPhotoAction({ queueId }: { queueId: string }) {
  const [state, dispatch, pending] = useActionState(removeReportedPhotoAction, null)
  const error = (state as { error?: string } | null)?.error
  return (
    <form
      action={dispatch}
      onSubmit={(e) => {
        if (!window.confirm('Remove this photo from the page? This cannot be undone.')) e.preventDefault()
      }}
      className="flex items-center gap-2"
    >
      {error && <p className="font-body text-xs text-red-600">{error}</p>}
      <input type="hidden" name="queue_id" value={queueId} />
      <button
        type="submit"
        disabled={pending}
        className="font-subhead text-xs font-semibold text-red-700 hover:text-red-900 disabled:opacity-50"
      >
        Remove Photo
      </button>
    </form>
  )
}
