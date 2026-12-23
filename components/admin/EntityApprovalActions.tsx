'use client'

import { useActionState, useState } from 'react'
import { Loader2, CheckCircle, XCircle, AlertCircle } from 'lucide-react'
import {
  KIT_ALERT,
  KIT_APPROVE,
  KIT_BOX,
  KIT_DANGER,
  KIT_FIELD,
  KIT_LABEL,
  KIT_OPEN_FORM,
  KIT_SECONDARY,
  KIT_WORDS,
} from '@/components/admin/refresh/buttons'
import { approveEntityAction } from '@/lib/actions/admin/approveEntity'
import { rejectEntityAction } from '@/lib/actions/admin/rejectEntity'

const REJECTION_PRESETS = [
  { label: 'Select a preset reason…', value: '' },
  { label: 'Does Not Meet Editorial Focus', value: 'This submission does not meet our current editorial guidelines.' },
  { label: 'Incomplete Information', value: 'We need more information to review this listing. Please resubmit with complete details.' },
  { label: 'Duplicate Listing', value: 'A listing for this business already exists in our directory.' },
  { label: 'Appears Inactive', value: 'We were unable to verify that this business is currently active.' },
  { label: 'Unverifiable Information', value: 'The information provided could not be verified. Please ensure all details are accurate and resubmit.' },
]

interface Props {
  listingId: string
  listingName: string
}

export function EntityApprovalActions({ listingId, listingName }: Props) {
  const [approveState, approveAction, isApproving] = useActionState(approveEntityAction, null)
  const [rejectState, rejectAction, isRejecting] = useActionState(rejectEntityAction, null)
  const [showRejectForm, setShowRejectForm] = useState(false)
  const [rejectReason, setRejectReason] = useState('')

  if (approveState && 'success' in approveState) {
    return (
      <div
        role="status"
        className={`flex items-center gap-2 ${KIT_BOX}`}
      >
        <CheckCircle
          className="size-4 shrink-0 text-ink"
          aria-hidden="true"
        />
        <p className={`font-subhead font-semibold ${KIT_WORDS}`}>
          {listingName} has been approved and published.
        </p>
      </div>
    )
  }

  if (rejectState && 'success' in rejectState) {
    return (
      <div
        role="status"
        className={`flex items-center gap-2 ${KIT_BOX}`}
      >
        <XCircle className="size-4 shrink-0 text-ink" aria-hidden="true" />
        <p className={`font-subhead font-semibold ${KIT_WORDS}`}>
          {listingName} has been rejected.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {/* Error banners */}
      {approveState && 'error' in approveState && (
        <div
          role="alert"
          className={`flex items-center gap-2 ${KIT_ALERT}`}
        >
          <AlertCircle className="size-4 text-red-500 shrink-0" aria-hidden="true" />
          <p className={`font-body ${KIT_WORDS}`}>{approveState.error}</p>
        </div>
      )}
      {rejectState && 'error' in rejectState && (
        <div
          role="alert"
          className={`flex items-center gap-2 ${KIT_ALERT}`}
        >
          <AlertCircle className="size-4 text-red-500 shrink-0" aria-hidden="true" />
          <p className={`font-body ${KIT_WORDS}`}>{rejectState.error}</p>
        </div>
      )}

      {/* Approve */}
      <form action={approveAction}>
        <input type="hidden" name="listing_id" value={listingId} />
        <button
          type="submit"
          disabled={isApproving || isRejecting}
          className={`w-full disabled:cursor-not-allowed font-subhead transition-colors ${KIT_APPROVE}`}
        >
          {isApproving && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          {isApproving ? 'Approving…' : 'Approve & Publish'}
        </button>
      </form>

      {/* Reject */}
      {!showRejectForm ? (
        <button
          type="button"
          onClick={() => setShowRejectForm(true)}
          disabled={isApproving || isRejecting}
          className={`w-full disabled:cursor-not-allowed font-subhead transition-colors ${KIT_DANGER}`}
        >
          Reject
        </button>
      ) : (
        <form
          action={rejectAction}
          className={`space-y-3 border-red-200 ${KIT_OPEN_FORM}`}
        >
          <input type="hidden" name="listing_id" value={listingId} />
          <div>
            <label
              htmlFor="reject-reason"
              className={`block font-subhead mb-2 ${KIT_LABEL}`}
            >
              Rejection Reason{' '}
            </label>
            <select
              aria-label="Preset rejection reason"
              className={`w-full mb-2 border font-body focus:outline-none focus:ring-2 focus:ring-red-400/40 ${KIT_FIELD}`}
              onChange={(e) => {
                if (e.target.value) setRejectReason(e.target.value)
              }}
              defaultValue=""
            >
              {REJECTION_PRESETS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
            <textarea
              id="reject-reason"
              name="reason"
              rows={3}
              required
              maxLength={500}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Explain why this listing is being rejected…"
              className={`w-full border font-body focus:outline-none focus:ring-2 focus:ring-red-400/40 resize-none placeholder:text-transparent ${KIT_FIELD}`}
            />
            <p className="mt-0.5 text-right font-subhead text-[13px] leading-[1.3333] tabular-nums text-charcoal">
              {rejectReason.length}/500
            </p>
          </div>
          <div className="flex gap-2 flex-wrap">
            <button
              type="submit"
              disabled={isRejecting || !rejectReason.trim()}
              className={`flex-1 disabled:cursor-not-allowed font-subhead transition-colors ${KIT_DANGER}`}
            >
              {isRejecting && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              {isRejecting ? 'Rejecting…' : 'Confirm Rejection'}
            </button>
            <button
              type="button"
              onClick={() => setShowRejectForm(false)}
              className={`font-subhead transition-colors ${KIT_SECONDARY}`}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
