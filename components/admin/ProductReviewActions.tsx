'use client'

import { useActionState, useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'

import {
  clearStrikesAction,
  productReviewAction,
  type ProductReviewState,
} from '@/lib/actions/admin/productReview'
import { REJECT_REASONS, REVIEW_NOTE_MAX, type ReviewItemKind } from '@/lib/marketplace/moderation'
import { cn } from '@/lib/utils'

// Ticket 223 (+355). The buttons on one card of /admin/marketplace/review.
// Which buttons show depends on what the card is about; the server checks
// again (reviewDecisions.ts), so a stale page can't do the wrong thing.

// A decision re-renders the queue (revalidatePath), so the card that was
// answered leaves the page with its own status line. The result goes to
// ReviewFlash at the top of the page instead, which stays.
const FLASH_EVENT = 'shop-review-done'

function announce(state: ProductReviewState): ProductReviewState {
  if (state?.ok && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(FLASH_EVENT, { detail: state.message }))
  }
  return state
}

async function reviewAndAnnounce(prev: ProductReviewState, formData: FormData) {
  return announce(await productReviewAction(prev, formData))
}

async function clearAndAnnounce(prev: ProductReviewState, formData: FormData) {
  return announce(await clearStrikesAction(prev, formData))
}

export function ReviewFlash() {
  const [message, setMessage] = useState<string | null>(null)
  useEffect(() => {
    const onDone = (e: Event) => setMessage((e as CustomEvent<string>).detail)
    window.addEventListener(FLASH_EVENT, onDone)
    return () => window.removeEventListener(FLASH_EVENT, onDone)
  }, [])
  if (!message) return null
  return (
    <p role="status" className="rounded-lg bg-green-50 px-4 py-3 font-body text-sm text-green-800" data-review-flash="">
      {message}
    </p>
  )
}

const FIELD =
  'w-full rounded-lg border border-charcoal/15 bg-white px-3 py-2 font-body text-sm text-brand-black focus:outline-none focus:ring-2 focus:ring-amber-gold/40'
const LABEL = 'block font-subhead text-xs font-semibold text-charcoal-soft mb-1'

function Button({
  name,
  value,
  label,
  pending,
  tone = 'dark',
}: {
  name?: string
  value?: string
  label: string
  pending: boolean
  tone?: 'dark' | 'light' | 'danger'
}) {
  return (
    <button
      type="submit"
      name={name}
      value={value}
      disabled={pending}
      className={cn(
        'inline-flex items-center gap-2 h-9 px-4 rounded-full font-subhead font-bold text-xs transition-colors disabled:opacity-50',
        tone === 'dark' && 'bg-brand-black text-white hover:bg-charcoal',
        tone === 'light' && 'border border-charcoal/20 text-brand-black hover:border-charcoal/40',
        tone === 'danger' && 'bg-red-700 text-white hover:bg-red-800'
      )}
    >
      {pending && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
      {label}
    </button>
  )
}

function Notice({ state }: { state: ProductReviewState }) {
  if (!state) return null
  return state.ok ? (
    <p role="status" className="font-body text-sm text-green-800">
      {state.message}
    </p>
  ) : (
    <p role="alert" className="font-body text-sm text-red-700">
      {state.error}
    </p>
  )
}

function Note({ id, label, required = false }: { id: string; label: string; required?: boolean }) {
  return (
    <div>
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <textarea id={id} name="note" rows={2} maxLength={REVIEW_NOTE_MAX} required={required} className={FIELD} />
    </div>
  )
}

export function ProductReviewActions({
  queueId,
  kind,
  canRequestProof,
  proofOpen,
}: {
  queueId: string
  kind: ReviewItemKind
  canRequestProof: boolean
  /** A Proof Photo is already requested for this product. */
  proofOpen: boolean
}) {
  const [state, dispatch, pending] = useActionState(reviewAndAnnounce, null)
  const [panel, setPanel] = useState<'none' | 'reject' | 'proof' | 'uphold'>('none')
  const done = state?.ok === true

  if (done) return <Notice state={state} />

  const hidden = <input type="hidden" name="queue_id" value={queueId} />

  if (kind === 'held_photo') {
    return (
      <div className="space-y-2">
        <form action={dispatch} className="flex flex-wrap gap-2">
          {hidden}
          <Button name="decision" value="photo_approve" label="Approve as Real" pending={pending} />
          <Button name="decision" value="photo_styled" label="Move to Styled" pending={pending} tone="light" />
          <Button name="decision" value="photo_remove" label="Remove Photo" pending={pending} tone="danger" />
        </form>
        <Notice state={state} />
      </div>
    )
  }

  const isReport = kind === 'listing_report'
  const isProof = kind === 'proof_uploaded'

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {isReport ? (
          <form action={dispatch}>
            {hidden}
            <Button name="decision" value="dismiss_reports" label="Dismiss Reports" pending={pending} />
          </form>
        ) : (
          <form action={dispatch}>
            {hidden}
            <Button
              name="decision"
              value={isProof ? 'approve_proof' : 'approve'}
              label={isProof ? 'Approve Proof' : 'Approve'}
              pending={pending}
            />
          </form>
        )}
        {isReport ? (
          <button
            type="button"
            onClick={() => setPanel(panel === 'uphold' ? 'none' : 'uphold')}
            className="h-9 px-4 rounded-full border border-red-700/40 font-subhead font-bold text-xs text-red-800 hover:border-red-700"
          >
            Uphold Report
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => setPanel(panel === 'reject' ? 'none' : 'reject')}
          className="h-9 px-4 rounded-full border border-charcoal/20 font-subhead font-bold text-xs text-brand-black hover:border-charcoal/40"
        >
          {isReport ? 'Reject Product' : 'Reject'}
        </button>
        {canRequestProof && !proofOpen ? (
          <button
            type="button"
            onClick={() => setPanel(panel === 'proof' ? 'none' : 'proof')}
            className="h-9 px-4 rounded-full border border-charcoal/20 font-subhead font-bold text-xs text-brand-black hover:border-charcoal/40"
          >
            Request Proof Photo
          </button>
        ) : null}
      </div>

      {panel === 'reject' && (
        <form action={dispatch} className="space-y-3 rounded-xl border border-charcoal/10 bg-[#f5f5f7] p-4">
          {hidden}
          <div>
            <label htmlFor={`${queueId}-reason`} className={LABEL}>
              Reason
            </label>
            <select id={`${queueId}-reason`} name="reason" required defaultValue="" className={FIELD}>
              <option value="" disabled>
                Choose a Reason
              </option>
              {REJECT_REASONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
          <Note id={`${queueId}-reject-note`} label="Note to the Seller" />
          <div className="flex flex-wrap gap-2">
            <Button name="decision" value="reject" label="Reject" pending={pending} />
            <Button name="decision" value="reject_strike" label="Reject + Strike" pending={pending} tone="danger" />
          </div>
        </form>
      )}

      {panel === 'uphold' && (
        <form action={dispatch} className="space-y-3 rounded-xl border border-red-700/20 bg-red-50 p-4">
          {hidden}
          <p className="font-body text-sm text-charcoal">
            The product comes down and the seller gets a strike and an email.
          </p>
          <Note id={`${queueId}-uphold-note`} label="Note to the Seller" />
          <Button name="decision" value="uphold_report" label="Uphold Report" pending={pending} tone="danger" />
        </form>
      )}

      {panel === 'proof' && (
        <form action={dispatch} className="space-y-3 rounded-xl border border-charcoal/10 bg-[#f5f5f7] p-4">
          {hidden}
          <p className="font-body text-sm text-charcoal">
            The seller has 7 days to send a photo of the item next to a handwritten note with the shop name and the
            date. No strike. It stays in the Shop while they send it.
          </p>
          <Note id={`${queueId}-proof-note`} label="Note to the Seller" />
          <Button name="decision" value="request_proof" label="Send Request" pending={pending} />
        </form>
      )}

      <Notice state={state} />
    </div>
  )
}

export function ClearStrikesForm({ listingId }: { listingId: string }) {
  const [state, dispatch, pending] = useActionState(clearAndAnnounce, null)
  if (state?.ok) return <Notice state={state} />
  return (
    <form action={dispatch} className="space-y-2">
      <input type="hidden" name="listing_id" value={listingId} />
      <Note id={`${listingId}-clear-note`} label="Why" required />
      <Button label="Clear Strikes" pending={pending} tone="light" />
      <Notice state={state} />
    </form>
  )
}
