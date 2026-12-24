'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useId, useRef, useState, useTransition, type ReactNode } from 'react'

import { Card } from '@/components/signed-in/kit/Card'
import { Notice } from '@/components/signed-in/kit/Notice'
import { BTN_APPROVE, BTN_DANGER, BTN_SECONDARY, FIELD } from '@/components/admin/refresh/buttons'
import { useDecisionToasts } from '@/components/admin/refresh/DecisionToasts'
import { approveClaimAction } from '@/lib/actions/admin/approveClaim'
import { moderateReviewAction } from '@/lib/actions/admin/moderateReview'
import { moderateReviewUpdateAction } from '@/lib/actions/admin/moderateReviewUpdate'
import { moveBackAction, type DecisionKind } from '@/lib/actions/admin/moveBack'
import { rejectClaimAction } from '@/lib/actions/admin/rejectClaim'

const FAILED = "That didn't go through. Please try again."

type Result = { error: string } | { success: true } | null

/** Send one decision. Nothing leaves the list until the answer is back. */
export function useDecision() {
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const run = (
    action: (prev: null, data: FormData) => Promise<unknown>,
    fields: Record<string, string>,
    done: () => void
  ) => {
    if (pending) return
    setError(null)
    start(async () => {
      const data = new FormData()
      for (const [k, v] of Object.entries(fields)) data.set(k, v)
      try {
        const result = (await action(null, data)) as Result
        if (result && 'success' in result) done()
        else setError(result?.error ?? FAILED)
      } catch {
        setError(FAILED)
      }
    })
  }
  return { error, setError, pending, run }
}

export function DecisionError({ error }: { error: string | null }) {
  if (!error) return null
  return (
    <Notice tone="problem" alert>
      {error}
    </Notice>
  )
}

/** Why it was turned down, then the button that does it. */
export function ReasonForm({
  children,
  pending,
  onSubmit,
  onCancel,
  confirm = 'Confirm Rejection',
  busy = 'Rejecting…',
}: {
  children: ReactNode
  pending: boolean
  confirm?: string
  busy?: string
  onSubmit: (data: FormData) => void
  onCancel: () => void
}) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit(new FormData(e.currentTarget))
      }}
      className="grid gap-4"
    >
      {children}
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={pending} className={BTN_DANGER}>
          {pending ? busy : confirm}
        </button>
        <button type="button" onClick={onCancel} className={BTN_SECONDARY}>
          Cancel
        </button>
      </div>
    </form>
  )
}

/** A text box with its hint under the label (rule 25). It takes the focus. */
function ReasonField({
  hint,
  optional = false,
  name,
}: {
  hint: string
  optional?: boolean
  name: string
}) {
  const id = useId()
  const box = useRef<HTMLTextAreaElement>(null)
  useEffect(() => box.current?.focus(), [])
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="font-subhead text-base font-semibold text-ink">
        Reason
        {optional && <span className="font-normal text-charcoal"> · Optional</span>}
      </label>
      <p id={`${id}-hint`} className="m-0 font-body text-sm text-charcoal">
        {hint}
      </p>
      <textarea
        ref={box}
        id={id}
        name={name}
        rows={4}
        required={!optional}
        minLength={optional ? undefined : 5}
        maxLength={500}
        aria-describedby={`${id}-hint`}
        className={FIELD}
      />
    </div>
  )
}

interface DecideProps {
  line: string
  approve: { label: string; busy: string; onClick: () => void }
  reject: string
  /** The button under the reason, when it isn't "Confirm Rejection". */
  confirm?: { label: string; busy: string }
  reason: ReactNode
  onReject: (data: FormData) => void
  pending: boolean
  error: string | null
}

function DecideCard({
  line,
  approve,
  reject,
  confirm,
  reason,
  onReject,
  pending,
  error,
}: DecideProps) {
  const [asking, setAsking] = useState(false)
  const rejectRef = useRef<HTMLButtonElement>(null)
  const cancelled = useRef(false)
  useEffect(() => {
    if (!asking && cancelled.current) rejectRef.current?.focus()
  }, [asking])
  return (
    <Card title="Decide" titleId="decide-title">
      <div className="grid gap-4">
        <p className="m-0 font-body text-base text-charcoal">{line}</p>
        <DecisionError error={error} />
        {asking ? (
          <ReasonForm
            pending={pending}
            confirm={confirm?.label}
            busy={confirm?.busy}
            onSubmit={onReject}
            onCancel={() => {
              cancelled.current = true
              setAsking(false)
            }}
          >
            {reason}
          </ReasonForm>
        ) : (
          <div className="grid gap-3">
            <button
              type="button"
              disabled={pending}
              onClick={approve.onClick}
              className={BTN_APPROVE}
            >
              {pending ? approve.busy : approve.label}
            </button>
            <button
              ref={rejectRef}
              type="button"
              disabled={pending}
              onClick={() => setAsking(true)}
              className={BTN_DANGER}
            >
              {reject}
            </button>
          </div>
        )}
      </div>
    </Card>
  )
}

export function ClaimDecide({
  claimId,
  place,
  claimant,
  nextId,
}: {
  claimId: string
  place: string
  claimant: string
  nextId: string | null
}) {
  const router = useRouter()
  const { decided } = useDecisionToasts()
  const { error, pending, run } = useDecision()
  const leave = (approved: boolean) => {
    decided(
      {
        kind: 'claim',
        id: claimId,
        from: approved ? 'approved' : 'rejected',
        place,
        verb: approved ? 'Approved' : 'Rejected',
        rest: `. It moved to ${approved ? 'Approved' : 'Rejected'}.`,
        undo: approved ? 'Undo Approval' : 'Undo Rejection',
      },
      nextId
    )
    router.push('/admin/claims')
  }
  return (
    <DecideCard
      line={`Approving gives ${claimant} the owner tools for this page and emails them. You can undo for 10 seconds.`}
      approve={{
        label: 'Approve Claim',
        busy: 'Approving…',
        onClick: () => run(approveClaimAction, { claim_id: claimId }, () => leave(true)),
      }}
      reject="Reject Claim"
      reason={<ReasonField name="reason" hint={`${claimant} gets this reason by email.`} />}
      onReject={(data) =>
        run(
          rejectClaimAction,
          { claim_id: claimId, reason: String(data.get('reason') ?? '') },
          () => leave(false)
        )
      }
      pending={pending}
      error={error}
    />
  )
}

export function ReviewDecide({
  reviewId,
  place,
  hasPhotos,
  nextId,
}: {
  reviewId: string
  place: string
  hasPhotos: boolean
  nextId: string | null
}) {
  const router = useRouter()
  const { decided } = useDecisionToasts()
  const { error, pending, run } = useDecision()
  const send = (published: boolean, reason = '') =>
    run(
      moderateReviewAction,
      {
        review_id: reviewId,
        decision: published ? 'published' : 'rejected',
        rejection_reason: reason,
      },
      () => {
        decided(
          {
            kind: 'review',
            id: reviewId,
            from: published ? 'published' : 'rejected',
            place,
            verb: published ? 'Published the review of' : 'Rejected the review of',
            rest: `. It moved to ${published ? 'Published' : 'Rejected'}.`,
            undo: published ? 'Undo Publishing' : 'Undo Rejection',
          },
          nextId
        )
        router.push('/admin/reviews')
      }
    )
  return (
    <DecideCard
      line={`Publishing puts the review${hasPhotos ? ' and its photos' : ''} on ${place}'s page. You can undo for 10 seconds.`}
      approve={{ label: 'Publish Review', busy: 'Publishing…', onClick: () => send(true) }}
      reject="Reject Review"
      reason={<ReasonField name="reason" optional hint="The member sees this under My Reviews." />}
      onReject={(data) => send(false, String(data.get('reason') ?? ''))}
      pending={pending}
      error={error}
    />
  )
}

/** Ticket 478: an update goes under a review that is already on the page. */
export function ReviewUpdateDecide({
  updateId,
  place,
  reviewLive,
  nextId,
}: {
  updateId: string
  place: string
  reviewLive: boolean
  nextId: string | null
}) {
  const router = useRouter()
  const { decided } = useDecisionToasts()
  const { error, pending, run } = useDecision()
  const send = (published: boolean, reason = '') =>
    run(
      moderateReviewUpdateAction,
      {
        update_id: updateId,
        decision: published ? 'published' : 'rejected',
        rejection_reason: reason,
      },
      () => {
        decided(
          {
            kind: 'review_update',
            id: updateId,
            from: published ? 'published' : 'rejected',
            place,
            verb: published
              ? 'Published the update to a review of'
              : "Didn't publish the update to a review of",
            rest: `. It moved to ${published ? 'Published' : 'Rejected'}.`,
            undo: published ? 'Undo Publishing' : 'Undo Rejection',
          },
          nextId
        )
        router.push('/admin/reviews')
      }
    )
  return (
    <DecideCard
      line={
        reviewLive
          ? `Publishing puts the update under the first review on ${place}'s page. If you don't publish it, the member sees the reason you write. You can undo for 10 seconds.`
          : "The first review isn't live, so this update can't be published yet."
      }
      approve={{ label: 'Publish Update', busy: 'Publishing…', onClick: () => send(true) }}
      reject="Don't Publish"
      confirm={{ label: "Don't Publish", busy: 'Saving…' }}
      reason={
        <ReasonField
          name="reason"
          hint="The member sees this under My Reviews, and can fix the update and send it again."
        />
      }
      onReject={(data) => send(false, String(data.get('reason') ?? ''))}
      pending={pending}
      error={error}
    />
  )
}

/**
 * Ticket 428: the way back after the 10 seconds, on every approved and
 * rejected item. The timer is never the only one.
 */
export function MoveBack({
  kind,
  id,
  from,
  place,
}: {
  kind: DecisionKind
  id: string
  from: string
  place: string
}) {
  const { say } = useDecisionToasts()
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  return (
    <div className="grid justify-items-start gap-3">
      <DecisionError error={error} />
      <button
        type="button"
        disabled={pending}
        className={BTN_SECONDARY}
        aria-label={`Move Back to Pending: ${place}`}
        onClick={() => {
          setError(null)
          start(async () => {
            try {
              const result = await moveBackAction({ kind, id, from })
              if ('error' in result) return setError(result.error)
              say(
                <>
                  <b className="font-semibold">{place}</b> is back in Pending.
                  {result.emailed && ' An email about the first decision had already gone out.'}
                </>
              )
              const title = document.querySelector<HTMLElement>('main h1')
              if (title) {
                title.tabIndex = -1
                title.focus()
              }
            } catch {
              setError(FAILED)
            }
          })
        }}
      >
        {pending ? 'Moving…' : 'Move Back to Pending'}
      </button>
    </div>
  )
}
