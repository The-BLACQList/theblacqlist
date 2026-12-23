'use client'

import { useActionState } from 'react'
import { actionName } from '@/components/account/refresh/look'
import { KIT_APPROVE, KIT_ERROR, KIT_SECONDARY } from '@/components/admin/refresh/buttons'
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
    <div className="flex items-center gap-2 flex-wrap">
      {error && (
        <p role="alert" className={`${KIT_ERROR}`}>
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
          className={`font-subhead ${KIT_APPROVE}`}
        >
          Resolve
        </button>
      </form>
      <form action={dismissDispatch}>
        <input type="hidden" name="queue_id" value={queueId} />
        <input type="hidden" name="decision" value="dismissed" />
        <input type="hidden" name="revalidate_path" value={revalidatePath} />
        <button
          type="submit"
          disabled={isPending}
          aria-label={name && actionName('Dismiss', name)}
          className={`font-subhead ${KIT_SECONDARY}`}
        >
          Dismiss
        </button>
      </form>
    </div>
  )
}
