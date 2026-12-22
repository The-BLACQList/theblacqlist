'use client'

import { useActionState } from 'react'
import { actionName } from '@/components/account/refresh/look'
import { NEW_DANGER, NEW_ERROR, NEW_SECONDARY } from '@/components/admin/refresh/buttons'
import { liftMessagingSuspensionAction, suspendMessagingAction } from '@/lib/actions/admin/suspendMessaging'

interface Props {
  queueId: string
  reportedUserId: string | null
  suspended: boolean
  /** What the buttons are about, for their accessible names (rule 19). */
  name?: string
}

/**
 * Suspend works from the report (the user id is read from the queue item on
 * the server). Lift works on the user and shows whenever they are suspended,
 * including on already-resolved reports.
 */
export function MessagingSuspensionActions({ queueId, reportedUserId, suspended, name }: Props) {
  const [suspendState, suspendDispatch, suspendPending] = useActionState(
    suspendMessagingAction,
    null
  )
  const [liftState, liftDispatch, liftPending] = useActionState(liftMessagingSuspensionAction, null)
  const error =
    (suspendState && 'error' in suspendState ? suspendState.error : null) ??
    (liftState && 'error' in liftState ? liftState.error : null)

  if (!reportedUserId) return null

  return (
    <div className="flex items-center gap-2">
      {error && (
        <p role="alert" className={`font-body text-xs text-red-600 ${NEW_ERROR}`}>
          {error}
        </p>
      )}
      {suspended ? (
        <form action={liftDispatch}>
          <input type="hidden" name="user_id" value={reportedUserId} />
          <button
            type="submit"
            disabled={liftPending}
            aria-label={name && actionName('Lift Suspension', name)}
            className={`font-subhead text-xs font-semibold text-charcoal-soft hover:text-charcoal disabled:opacity-50 ${NEW_SECONDARY}`}
          >
            Lift Suspension
          </button>
        </form>
      ) : (
        <form
          action={suspendDispatch}
          onSubmit={(e) => {
            if (
              !window.confirm(
                'Suspend this user from messaging on every business? This also resolves the report.'
              )
            ) {
              e.preventDefault()
            }
          }}
        >
          <input type="hidden" name="queue_id" value={queueId} />
          <button
            type="submit"
            disabled={suspendPending}
            aria-label={name && actionName('Suspend Messaging', name)}
            className={`font-subhead text-xs font-semibold text-red-700 hover:text-red-900 disabled:opacity-50 ${NEW_DANGER}`}
          >
            Suspend Messaging
          </button>
        </form>
      )}
    </div>
  )
}
