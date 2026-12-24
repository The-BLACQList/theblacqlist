'use client'

import { useActionState, useState } from 'react'
import { CheckCircle, Loader2 } from 'lucide-react'
import { reportReviewAction } from '@/lib/actions/reviews/reportReview'
import { REPORT_NOTE_MAX_LENGTH, REPORT_REASONS, REPORT_REASON_LABELS } from '@/lib/messaging/constants'
import type { ReviewReportTarget } from '@/lib/reviews/reportTargets'
import { cn } from '@/lib/utils'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'

const TITLES: Record<ReviewReportTarget, string> = {
  review: 'Report This Review',
  reply: 'Report This Reply',
  update: 'Report This Update',
  update_reply: 'Report This Reply',
}

/**
 * Ticket 303. A small "Report" link on a published review or on the owner's
 * reply. Signed-out people are asked to sign in by the action's error. The
 * person reported is never told who reported them.
 */
export function ReportReviewDialog({
  reviewId,
  target = 'review',
  className,
}: {
  reviewId: string
  target?: ReviewReportTarget
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const [round, setRound] = useState(0)
  const title = TITLES[target]

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setRound((r) => r + 1)
      }}
    >
      <DialogTrigger asChild>
        <button
          type="button"
          aria-label={title}
          className={cn(
            'font-body text-[11px] text-charcoal-soft hover:text-charcoal underline underline-offset-2',
            className
          )}
        >
          Report
        </button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader className="px-5 py-4 pr-12 border-b border-charcoal/10">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="font-body text-sm text-charcoal-soft">
            A person on our team reads every report. We won&apos;t say who reported it.
          </DialogDescription>
        </DialogHeader>
        <ReportReviewForm key={round} reviewId={reviewId} target={target} />
      </DialogContent>
    </Dialog>
  )
}

function ReportReviewForm({ reviewId, target }: { reviewId: string; target: ReviewReportTarget }) {
  const [state, formAction, isPending] = useActionState(reportReviewAction, null)
  const [reason, setReason] = useState<string>('')
  const [note, setNote] = useState('')

  if (state && 'success' in state) {
    return (
      <div className="px-5 py-8 text-center" role="status" aria-live="polite">
        <CheckCircle className="size-10 text-green-600 mx-auto mb-3" aria-hidden="true" />
        <p className="font-subhead text-base font-semibold text-brand-black mb-1">Thanks for Telling Us</p>
        <p className="font-body text-sm text-charcoal-soft mb-4">
          We&apos;ll review it and take action if it breaks our Community Guidelines.
        </p>
        <DialogClose className="inline-flex items-center h-11 px-5 rounded-full bg-charcoal/8 text-brand-black font-subhead font-semibold text-sm hover:bg-charcoal/15 transition-colors">
          Close
        </DialogClose>
      </div>
    )
  }

  const noteId = `report-review-note-${reviewId}-${target}`

  return (
    <form action={formAction} className="px-5 py-4 space-y-4">
      <input type="hidden" name="review_id" value={reviewId} />
      <input type="hidden" name="target" value={target} />

      <fieldset>
        <legend className="font-subhead text-xs font-semibold text-charcoal-soft mb-2">What&apos;s Wrong?</legend>
        <ul className="space-y-2">
          {REPORT_REASONS.map((r) => (
            <li key={r}>
              <label
                className={cn(
                  'flex items-center gap-3 px-3 py-2.5 rounded-lg border cursor-pointer transition-colors',
                  reason === r ? 'border-amber-gold/40 bg-amber-50/40' : 'border-charcoal/12 hover:border-charcoal/20'
                )}
              >
                <input
                  type="radio"
                  name="reason"
                  value={r}
                  required
                  checked={reason === r}
                  onChange={() => setReason(r)}
                  className="border-charcoal/30 text-amber focus:ring-amber-gold/40"
                />
                <span className="font-body text-sm text-brand-black">{REPORT_REASON_LABELS[r]}</span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>

      <div>
        <label htmlFor={noteId} className="block font-subhead text-xs font-semibold text-charcoal-soft mb-1">
          Anything Else? (Optional)
        </label>
        <textarea
          id={noteId}
          name="note"
          rows={3}
          maxLength={REPORT_NOTE_MAX_LENGTH}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="w-full rounded-lg border border-charcoal/15 bg-white px-3 py-2 font-body text-sm text-brand-black focus:outline-none focus:ring-2 focus:ring-amber-gold/40 resize-y"
        />
        <p className="mt-1 font-body text-xs text-charcoal-soft text-right">
          {note.length}/{REPORT_NOTE_MAX_LENGTH}
        </p>
      </div>

      {state && 'error' in state && (
        <p role="alert" className="font-body text-sm text-red-700">
          {state.error}
        </p>
      )}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={isPending || !reason}
          className="inline-flex items-center gap-2 h-11 px-6 rounded-full bg-brand-black text-white font-subhead font-bold text-sm hover:bg-charcoal transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isPending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          Send Report
        </button>
      </div>
    </form>
  )
}
