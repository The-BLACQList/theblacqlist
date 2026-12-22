'use client'

import { startTransition, useActionState, useState, type ReactNode } from 'react'
import { Loader2 } from 'lucide-react'

import {
  answerCaseAction,
  disputeNoteAction,
  escalateCaseAction,
  openCaseAction,
  refundCaseAction,
  refundDigitalAction,
  sellerRefundAction,
  withdrawCaseAction,
} from '@/lib/actions/marketplace/buyerProtection'

// Ticket 228: the buyer protection forms. Shopper: Ask for Help, Withdraw,
// Ask The BLACQList to Decide, Refund This Item. Seller: Answer, Refund, Add
// a Note for the Bank. Each action checks who is asking again.

type State = { ok: true; message: string } | { ok?: false; error: string } | null
type Action = (prev: State, fd: FormData) => Promise<State>

export const BUTTON =
  'inline-flex min-h-[44px] items-center gap-2 rounded-full bg-amber-gold px-5 font-subhead text-sm font-bold text-brand-black hover:bg-light-gold disabled:opacity-50'
export const QUIET =
  'inline-flex min-h-[44px] items-center gap-2 rounded-full border border-charcoal/20 bg-white px-5 font-subhead text-sm font-semibold text-brand-black hover:border-amber-gold disabled:opacity-50'
export const INPUT =
  'w-full rounded-lg border border-charcoal/20 bg-white px-3 py-2 font-body text-sm text-brand-black focus:border-amber-gold focus:outline-none'
export const LABEL = 'block font-subhead text-xs font-semibold text-charcoal'

export const PHOTOS_MAX = 3
const PHOTO_EDGE = 2000

/**
 * Phone photos are often over the 4.5 MB a request can carry, so each is
 * scaled to 2000 px and re-saved as JPEG in the browser first. A file the
 * browser can't read is sent as it is; the server checks it either way.
 */
export async function shrink(file: File): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, PHOTO_EDGE / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.85))
    return blob ? new File([blob], 'photo.jpg', { type: 'image/jpeg' }) : file
  } catch {
    return file
  }
}

export function ActionForm({
  action,
  hidden,
  submit,
  quiet,
  confirm,
  children,
  testId,
  photos,
}: {
  action: Action
  hidden: Record<string, string>
  submit: string
  quiet?: boolean
  /** Asked before sending, for the buttons that can't be undone. */
  confirm?: string
  children?: ReactNode
  testId: string
  /** Shrinks the `photos` files before sending. */
  photos?: boolean
}) {
  const [state, dispatch, pending] = useActionState(action, null)
  const [busy, setBusy] = useState(false)
  const done = !!state && 'ok' in state && state.ok === true

  return (
    <form
      action={dispatch}
      onSubmit={async (e) => {
        if (confirm && !window.confirm(confirm)) {
          e.preventDefault()
          return
        }
        if (!photos) return
        e.preventDefault()
        setBusy(true)
        const fd = new FormData(e.currentTarget)
        const files = fd.getAll('photos').filter((f): f is File => f instanceof File && f.size > 0)
        fd.delete('photos')
        for (const f of files.slice(0, PHOTOS_MAX)) fd.append('photos', await shrink(f))
        setBusy(false)
        startTransition(() => dispatch(fd))
      }}
      className="space-y-3"
      data-testid={testId}
    >
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending || busy || done} className={quiet ? QUIET : BUTTON}>
          {(pending || busy) && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          {submit}
        </button>
        {state && 'error' in state && (
          <p role="alert" className="font-body text-sm text-red-700">
            {state.error}
          </p>
        )}
        {done && (
          <p role="status" className="font-body text-sm text-charcoal">
            {state.message}
          </p>
        )}
      </div>
    </form>
  )
}

function PhotoInput({ label }: { label: string }) {
  return (
    <label className={LABEL}>
      {label}
      <input
        type="file"
        name="photos"
        multiple
        accept="image/jpeg,image/png,image/webp"
        className="mt-1 block font-body text-sm text-charcoal file:mr-3 file:h-9 file:rounded-full file:border-0 file:bg-charcoal/10 file:px-4 file:font-subhead file:text-xs file:font-semibold"
      />
    </label>
  )
}

/** Refund the whole part, or an amount before tax (the matching tax is added). */
export function RefundFields({ leftCents }: { leftCents: number }) {
  const [scope, setScope] = useState<'full' | 'amount'>('full')
  return (
    <fieldset className="space-y-2">
      <legend className={LABEL}>How Much</legend>
      <label className="flex items-center gap-2 font-body text-sm text-brand-black">
        <input type="radio" name="scope" value="full" checked={scope === 'full'} onChange={() => setScope('full')} />
        Everything Left ({(leftCents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })} With Tax)
      </label>
      <label className="flex items-center gap-2 font-body text-sm text-brand-black">
        <input type="radio" name="scope" value="amount" checked={scope === 'amount'} onChange={() => setScope('amount')} />
        Part of It
      </label>
      {scope === 'amount' && (
        <label className={LABEL}>
          Amount Before Tax (We Add the Matching Tax)
          <input name="amount" inputMode="decimal" placeholder="12.50" required className={`${INPUT} mt-1 sm:max-w-[10rem]`} />
        </label>
      )}
    </fieldset>
  )
}

// ─── Shopper ─────────────────────────────────────────────────────────────────

/** A guest order's link token rides along as a hidden field (guestLink.ts). */
const withGuest = (hidden: Record<string, string>, guestToken?: string) =>
  guestToken ? { ...hidden, guest_token: guestToken } : hidden

export function OpenCaseForm({
  partId,
  kinds,
  guestToken,
}: {
  partId: string
  kinds: { kind: string; label: string }[]
  guestToken?: string
}) {
  return (
    <ActionForm action={openCaseAction} hidden={withGuest({ seller_order_id: partId }, guestToken)} submit="Send to the Shop" testId="open-case-form" photos>
      <label className={LABEL}>
        What Went Wrong
        <select name="kind" required className={`${INPUT} mt-1 h-11`} defaultValue={kinds[0]?.kind}>
          {kinds.map((k) => (
            <option key={k.kind} value={k.kind}>
              {k.label}
            </option>
          ))}
        </select>
      </label>
      <label className={LABEL}>
        Tell the Shop What Happened
        <textarea name="note" required maxLength={2000} rows={4} className={`${INPUT} mt-1`} />
      </label>
      <PhotoInput label="Photos (Up to 3, Optional)" />
    </ActionForm>
  )
}

export function WithdrawCaseForm({ caseId, guestToken }: { caseId: string; guestToken?: string }) {
  return (
    <ActionForm
      action={withdrawCaseAction}
      hidden={withGuest({ case_id: caseId }, guestToken)}
      submit="Close My Request"
      quiet
      confirm="Close this request? You can open a new one later if it is still in time."
      testId="withdraw-case-form"
    />
  )
}

export function EscalateCaseForm({ caseId, guestToken }: { caseId: string; guestToken?: string }) {
  return (
    <ActionForm
      action={escalateCaseAction}
      hidden={withGuest({ case_id: caseId }, guestToken)}
      submit="Ask The BLACQList to Decide"
      testId="escalate-case-form"
    />
  )
}

export function RefundDigitalForm({ partId, guestToken }: { partId: string; guestToken?: string }) {
  return (
    <ActionForm
      action={refundDigitalAction}
      hidden={withGuest({ seller_order_id: partId }, guestToken)}
      submit="Refund Items Not Downloaded"
      quiet
      confirm="Refund the digital items you have not downloaded? Their downloads close."
      testId="refund-digital-form"
    />
  )
}

// ─── Seller ──────────────────────────────────────────────────────────────────

export function AnswerCaseForm({ caseId }: { caseId: string }) {
  return (
    <ActionForm action={answerCaseAction} hidden={{ case_id: caseId }} submit="Send Answer" quiet testId="answer-case-form">
      <label className={LABEL}>
        Your Answer to the Shopper
        <textarea name="note" required maxLength={2000} rows={3} className={`${INPUT} mt-1`} />
      </label>
    </ActionForm>
  )
}

export function RefundCaseForm({ caseId, leftCents, cancel }: { caseId: string; leftCents: number; cancel: boolean }) {
  return (
    <ActionForm
      action={refundCaseAction}
      hidden={{ case_id: caseId }}
      submit={cancel ? 'Cancel and Refund' : 'Refund the Shopper'}
      confirm="Refund the shopper? This can't be undone."
      testId="refund-case-form"
    >
      {!cancel && <RefundFields leftCents={leftCents} />}
    </ActionForm>
  )
}

export function SellerRefundForm({ partId, leftCents, requestKey }: { partId: string; leftCents: number; requestKey: string }) {
  return (
    <ActionForm
      action={sellerRefundAction}
      hidden={{ seller_order_id: partId, request_key: requestKey }}
      submit="Refund"
      quiet
      confirm="Refund the shopper? This can't be undone."
      testId="seller-refund-form"
    >
      <RefundFields leftCents={leftCents} />
    </ActionForm>
  )
}

export function DisputeNoteForm({ disputeId, listingId, note }: { disputeId: string; listingId: string; note: string | null }) {
  return (
    <ActionForm
      action={disputeNoteAction}
      hidden={{ dispute_id: disputeId, listing_id: listingId }}
      submit={note ? 'Update Your Note' : 'Save Your Note'}
      testId="dispute-note-form"
      photos
    >
      <label className={LABEL}>
        For the Bank: Tracking, Messages With the Shopper, What Was Sent
        <textarea name="note" required maxLength={2000} rows={4} defaultValue={note ?? ''} className={`${INPUT} mt-1`} />
      </label>
      <PhotoInput label="Photos (Up to 3, Optional)" />
    </ActionForm>
  )
}
