'use client'

import { useActionState } from 'react'
import { actionName } from '@/components/account/refresh/look'
import { NEW_APPROVE, NEW_ERROR, NEW_SECONDARY } from '@/components/admin/refresh/buttons'
import { resolveQueueItemAction } from '@/lib/actions/admin/resolveQueueItem'

interface Props {
  queueId: string
  revalidatePath?: string
  /** What the buttons are about, for their accessible names (rule 19). */
  name?: string
}

export function QueueItemActions({ queueId, revalidatePath = '/admin/reports', name }: Props) {
  const [resolveState, resolveDispatch, resolvePending] = useActionState(
    resolveQueueItemAction,
    null
  )
  const [dismissState, dismissDispatch, dismissPending] = useActionState(
    resolveQueueItemAction,
    null
  )

  const isPending = resolvePending || dismissPending
  const error =
    (resolveState as { error?: string } | null)?.error ??
    (dismissState as { error?: string } | null)?.error

  return (
    <div className="flex items-center gap-2 look-new:flex-wrap">
      {error && (
        <p role="alert" className={`font-body text-xs text-red-600 ${NEW_ERROR}`}>
          {error}
        </p>
      )}
      <form action={resolveDispatch}>
        <input type="hidden" name="queue_id" value={queueId} />
        <input type="hidden" name="decision" value="resolved" />
        <input type="hidden" name="revalidate_path" value={revalidatePath} />
        <button
          type="submit"
          disabled={isPending}
          aria-label={name && actionName('Resolve', name)}
          className={`font-subhead text-xs font-semibold text-green-700 hover:text-green-900 disabled:opacity-50 ${NEW_APPROVE}`}
        >
          Resolve
        </button>
      </form>
      <span aria-hidden="true" className="text-charcoal/20 look-new:hidden">
        ·
      </span>
      <form action={dismissDispatch}>
        <input type="hidden" name="queue_id" value={queueId} />
        <input type="hidden" name="decision" value="dismissed" />
        <input type="hidden" name="revalidate_path" value={revalidatePath} />
        <button
          type="submit"
          disabled={isPending}
          aria-label={name && actionName('Dismiss', name)}
          className={`font-subhead text-xs font-semibold text-charcoal-soft hover:text-charcoal disabled:opacity-50 ${NEW_SECONDARY}`}
        >
          Dismiss
        </button>
      </form>
    </div>
  )
}
