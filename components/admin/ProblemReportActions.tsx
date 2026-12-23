'use client'

import { useActionState, useId } from 'react'

import { actionName } from '@/components/account/refresh/look'
import {
  KIT_APPROVE,
  KIT_ERROR,
  KIT_FIELD,
  KIT_LABEL,
  KIT_SECONDARY,
} from '@/components/admin/refresh/buttons'
import { updateProblemReportAction } from '@/lib/actions/admin/updateProblemReport'
import type { ProblemReportStatus } from '@/lib/feedback/problem-report'

interface Props {
  reportId: string
  status: ProblemReportStatus
  prRef: string | null
  /** What the buttons are about, for their accessible names (rule 19). */
  name?: string
}

// The action row on /admin/feedback. Modeled on QueueItemActions: one form
// per transition, hidden inputs, errors inline. Which buttons show depends on
// where the report is:
//
//   new       -> Mark triaged · Mark fixed · Dismiss
//   triaged   -> Mark fixed · Dismiss
//   fixed     -> Reopen
//   dismissed -> Reopen
//
// The PR ref input is shared by the Mark fixed form only; typing a ref and
// clicking Mark triaged would silently drop it, so it lives inside that form.
export function ProblemReportActions({ reportId, status, prRef, name }: Props) {
  const [triageState, triageDispatch, triagePending] = useActionState(
    updateProblemReportAction,
    null
  )
  const [fixState, fixDispatch, fixPending] = useActionState(updateProblemReportAction, null)
  const [dismissState, dismissDispatch, dismissPending] = useActionState(
    updateProblemReportAction,
    null
  )
  const [reopenState, reopenDispatch, reopenPending] = useActionState(
    updateProblemReportAction,
    null
  )
  const prRefId = useId()

  const isPending = triagePending || fixPending || dismissPending || reopenPending
  const error =
    (triageState as { error?: string } | null)?.error ??
    (fixState as { error?: string } | null)?.error ??
    (dismissState as { error?: string } | null)?.error ??
    (reopenState as { error?: string } | null)?.error

  const closed = status === 'fixed' || status === 'dismissed'

  return (
    <div className="flex flex-col gap-4">
      {error && (
        <p role="alert" className={`${KIT_ERROR}`}>
          {error}
        </p>
      )}
      {closed ? (
        <form action={reopenDispatch}>
          <input type="hidden" name="report_id" value={reportId} />
          <input type="hidden" name="status" value="new" />
          <button
            type="submit"
            disabled={isPending}
            aria-label={name && actionName('Reopen', name)}
            className={`font-subhead ${KIT_SECONDARY}`}
          >
            Reopen
          </button>
        </form>
      ) : (
        <>
          <div className="flex items-center gap-2">
            {status === 'new' && (
              <>
                <form action={triageDispatch}>
                  <input type="hidden" name="report_id" value={reportId} />
                  <input type="hidden" name="status" value="triaged" />
                  <button
                    type="submit"
                    disabled={isPending}
                    aria-label={name && actionName('Mark Triaged', name)}
                    className={`font-subhead ${KIT_APPROVE}`}
                  >
                    Mark Triaged
                  </button>
                </form>
              </>
            )}
            <form action={dismissDispatch}>
              <input type="hidden" name="report_id" value={reportId} />
              <input type="hidden" name="status" value="dismissed" />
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
          <form action={fixDispatch} className="flex items-center gap-2 flex-wrap gap-x-3">
            <input type="hidden" name="report_id" value={reportId} />
            <input type="hidden" name="status" value="fixed" />
            <label htmlFor={prRefId} className={`sr-only not-sr-only w-full ${KIT_LABEL}`}>
              PR reference
            </label>
            <input
              id={prRefId}
              name="pr_ref"
              type="text"
              defaultValue={prRef ?? ''}
              placeholder="PR #"
              maxLength={64}
              className={`border font-body focus:outline-none focus:ring-1 focus:ring-amber-gold/40 w-32 placeholder:text-charcoal ${KIT_FIELD}`}
            />
            <button
              type="submit"
              disabled={isPending}
              aria-label={name && actionName('Mark Fixed', name)}
              className={`font-subhead ${status === 'new' ? KIT_SECONDARY : KIT_APPROVE}`}
            >
              Mark Fixed
            </button>
          </form>
        </>
      )}
    </div>
  )
}
