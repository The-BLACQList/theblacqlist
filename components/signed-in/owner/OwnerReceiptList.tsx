'use client'

import Link from 'next/link'
import { useActionState, useId, useState } from 'react'
import { Check, CircleAlert, Loader2 } from 'lucide-react'

import { actionName } from '@/components/account/refresh/look'
import { EmptyState } from '@/components/signed-in/kit/EmptyState'
import { fieldClass } from '@/components/signed-in/kit/FormSection'
import { submitKeeping } from '@/components/signed-in/kit/submitKeeping'
import { BTN_PRIMARY, BTN_SECONDARY } from '@/components/signed-in/member/look'
import { ReceiptImageButton } from '@/components/spend/ReceiptImageButton'
import { ownerRejectReceiptAction } from '@/lib/actions/owner/rejectReceipt'
import { ownerVerifyReceiptAction, type OwnerReceiptState } from '@/lib/actions/owner/verifyReceipt'
import type { ReceiptToVerify } from '@/lib/dashboard/receiptsToVerify'
import { supportDateLabel } from '@/lib/share/supportCard'
import { OWNER_REJECT_REASONS } from '@/lib/spend/owner-receipts'
import { FIX_REASON_MAX_LENGTH, OTHER_FIX_REASON } from '@/lib/spend/receipt-emails'
import { OWNER_CONNECTION_LABEL, yourLineHref } from '@/lib/spend/your-line'

interface ReviewNotice {
  text: string
  lineHref?: string
}

function dollars(cents: number) {
  return (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })
}

/**
 * Ticket 425 (Signed-In Refresh): the owner's receipts on the List template.
 * Drawn only while FEATURE_SIGNED_IN_REFRESH is on; ReceiptReviewList stays
 * the page off.
 *
 * Same answers and form fields as ReceiptReviewRow, in the new look: no gold
 * (rule 7), every button 44px and named for its receipt (rule 19), and the
 * receipt photo's alt says whose receipt it is (T20). The line that says what
 * just happened lives in the list, so it outlives the refresh that removes
 * the row (ticket 288).
 */
export function OwnerReceiptList({ receipts }: { receipts: ReceiptToVerify[] }) {
  const [notice, setNotice] = useState<ReviewNotice | null>(null)

  return (
    <>
      <div role="status" aria-live="polite" className="empty:hidden">
        {notice && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E7E6EB] bg-white px-5 py-4">
            <p className="flex min-w-0 items-start gap-2 font-subhead text-base text-ink">
              <Check className="mt-1 size-4 shrink-0 text-[#11633C]" aria-hidden="true" />
              {notice.text}
            </p>
            {notice.lineHref && (
              <Link href={notice.lineHref} className={BTN_SECONDARY}>
                {OWNER_CONNECTION_LABEL}
              </Link>
            )}
          </div>
        )}
      </div>

      {receipts.length === 0 ? (
        <EmptyState
          title="No Receipts Waiting"
          body="We'll email you when a shopper uploads a receipt for your business."
        />
      ) : (
        <ul
          aria-label="Receipts to Review"
          className="m-0 list-none divide-y divide-[#E7E6EB] overflow-hidden rounded-2xl border border-[#E7E6EB] bg-white p-0"
          data-testid="owner-receipts"
        >
          {receipts.map((r) => (
            <li key={r.id}>
              <OwnerReceiptRow receipt={r} onDone={setNotice} />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

function OwnerReceiptRow({ receipt, onDone }: { receipt: ReceiptToVerify; onDone: (n: ReviewNotice) => void }) {
  const [approveState, approve, approving] = useActionState<OwnerReceiptState, FormData>(async (prev, formData) => {
    const result = await ownerVerifyReceiptAction(prev, formData)
    if (result && 'success' in result) {
      onDone({
        text: `Approved. ${receipt.buyer}'s purchase now counts, and we've let them know.`,
        lineHref: receipt.joinsMap ? yourLineHref(receipt.listingId) : undefined,
      })
    }
    return result
  }, null)
  const [rejectState, reject, rejecting] = useActionState<OwnerReceiptState, FormData>(async (prev, formData) => {
    const result = await ownerRejectReceiptAction(prev, formData)
    if (result && 'success' in result) {
      onDone({ text: `Sent. We've asked ${receipt.buyer} to check their receipt.` })
    }
    return result
  }, null)
  const [showReject, setShowReject] = useState(false)
  const [reason, setReason] = useState('')
  const ids = useId()
  const busy = approving || rejecting

  const item = `${receipt.buyer} at ${receipt.listingName}`
  const amount = dollars(receipt.amountCents)
  const purchased = supportDateLabel(receipt.purchaseDate) ?? receipt.purchaseDate
  const error =
    (approveState && 'error' in approveState && approveState.error) ||
    (rejectState && 'error' in rejectState && rejectState.error) ||
    null

  if ((approveState && 'success' in approveState) || (rejectState && 'success' in rejectState)) return null

  return (
    <article aria-labelledby={`${ids}-title`} className="flex flex-col gap-3 px-4 py-4 md:px-5" data-testid="owner-receipt-row">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-[1_1_12rem]">
          <p id={`${ids}-title`} className="break-words font-subhead text-base font-semibold text-ink">
            {receipt.buyer}
          </p>
          <p className="break-words font-subhead text-sm text-charcoal">
            Supported {receipt.listingName} <span aria-hidden="true">·</span> Bought {purchased}
          </p>
        </div>
        <p className="shrink-0 font-subhead text-base font-semibold tabular-nums text-ink">{amount}</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {receipt.hasFile && (
          <ReceiptImageButton
            receiptId={receipt.id}
            filePath={receipt.filePath}
            businessLabel={item}
            alt={`Receipt from ${receipt.listingName}, ${amount}, ${purchased}`}
            ariaLabel={actionName('View Receipt', item)}
            className={BTN_SECONDARY}
          />
        )}
        <form action={approve}>
          <input type="hidden" name="receipt_id" value={receipt.id} />
          <button
            type="submit"
            disabled={busy}
            aria-label={actionName('Approve', item)}
            className={`${BTN_SECONDARY} disabled:cursor-not-allowed disabled:opacity-60`}
          >
            {approving ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Check className="size-4" aria-hidden="true" />}
            {approving ? 'Approving' : 'Approve'}
          </button>
        </form>
        {!showReject && (
          <button
            type="button"
            onClick={() => setShowReject(true)}
            disabled={busy}
            aria-label={actionName('Not Ours', item)}
            className={`${BTN_SECONDARY} disabled:cursor-not-allowed disabled:opacity-60`}
          >
            Not Ours
          </button>
        )}
      </div>

      {showReject && (
        <form onSubmit={submitKeeping(reject)} className="flex flex-col gap-3 rounded-xl border border-[#E7E6EB] bg-[#F4F4F7] p-4">
          <input type="hidden" name="receipt_id" value={receipt.id} />
          <fieldset className="m-0 flex flex-col gap-1 border-0 p-0">
            <legend className="mb-1 font-subhead text-base font-semibold text-ink">What&apos;s Wrong?</legend>
            <p className="mb-1 font-subhead text-sm text-charcoal">The shopper sees this so they can fix it.</p>
            {[...OWNER_REJECT_REASONS, OTHER_FIX_REASON].map((value) => (
              <label key={value} className="flex min-h-11 items-center gap-3 font-body text-base text-ink">
                <input
                  type="radio"
                  name="rejection_reason"
                  value={value}
                  required
                  checked={reason === value}
                  onChange={() => setReason(value)}
                  className="size-5 shrink-0 accent-ink"
                />
                {value === OTHER_FIX_REASON ? 'Something Else' : value}
              </label>
            ))}
          </fieldset>
          {reason === OTHER_FIX_REASON && (
            <div className="flex flex-col gap-1">
              <label htmlFor={`${ids}-other`} className="font-subhead text-sm font-semibold text-ink">
                Say What&apos;s Wrong
              </label>
              <input
                id={`${ids}-other`}
                name="rejection_reason_other"
                type="text"
                required
                maxLength={FIX_REASON_MAX_LENGTH}
                className={`${fieldClass(false)} max-w-md`}
              />
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy} className={`${BTN_PRIMARY} disabled:cursor-not-allowed disabled:opacity-60`}>
              {rejecting && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              {rejecting ? 'Sending' : 'Send to Shopper'}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowReject(false)
                setReason('')
              }}
              className={BTN_SECONDARY}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {error && (
        <p role="alert" className="flex items-start gap-1.5 font-subhead text-sm text-[#9E2A2A]">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
    </article>
  )
}
