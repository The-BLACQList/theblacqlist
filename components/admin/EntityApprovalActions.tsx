'use client'

import { useActionState, useState } from 'react'
import { Loader2, CheckCircle, XCircle, AlertCircle } from 'lucide-react'
import {
  NEW_APPROVE,
  NEW_DANGER,
  NEW_FIELD,
  NEW_LABEL,
  NEW_SECONDARY,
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

/** What happened, on the page's own grey in the new look: no green or red fill (rule 9). */
const BOX_NEW = 'look-new:rounded-xl look-new:border-[#E7E6EB] look-new:bg-[#F4F4F7]'
const WORDS_NEW = 'look-new:text-base look-new:text-ink'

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
        className={`flex items-center gap-2 rounded-lg bg-green-50 border border-green-200 px-4 py-3 ${BOX_NEW}`}
      >
        <CheckCircle
          className="size-4 text-green-600 shrink-0 look-new:text-ink"
          aria-hidden="true"
        />
        <p className={`font-subhead text-sm font-semibold text-green-700 ${WORDS_NEW}`}>
          {listingName} has been approved and published.
        </p>
      </div>
    )
  }

  if (rejectState && 'success' in rejectState) {
    return (
      <div
        role="status"
        className={`flex items-center gap-2 rounded-lg bg-red-50 border border-red-200 px-4 py-3 ${BOX_NEW}`}
      >
        <XCircle className="size-4 text-red-600 shrink-0 look-new:text-ink" aria-hidden="true" />
        <p className={`font-subhead text-sm font-semibold text-red-700 ${WORDS_NEW}`}>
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
          className={`flex items-center gap-2 rounded-lg bg-red-50 border border-red-200 px-4 py-3 look-new:border-[#9E2A2A] look-new:bg-white`}
        >
          <AlertCircle className="size-4 text-red-500 shrink-0" aria-hidden="true" />
          <p className={`font-body text-sm text-red-700 ${WORDS_NEW}`}>{approveState.error}</p>
        </div>
      )}
      {rejectState && 'error' in rejectState && (
        <div
          role="alert"
          className={`flex items-center gap-2 rounded-lg bg-red-50 border border-red-200 px-4 py-3 look-new:border-[#9E2A2A] look-new:bg-white`}
        >
          <AlertCircle className="size-4 text-red-500 shrink-0" aria-hidden="true" />
          <p className={`font-body text-sm text-red-700 ${WORDS_NEW}`}>{rejectState.error}</p>
        </div>
      )}

      {/* Approve */}
      <form action={approveAction}>
        <input type="hidden" name="listing_id" value={listingId} />
        <button
          type="submit"
          disabled={isApproving || isRejecting}
          className={`w-full inline-flex items-center justify-center gap-2 h-11 rounded-lg bg-green-600 hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-subhead font-bold text-sm transition-colors ${NEW_APPROVE}`}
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
          className={`w-full inline-flex items-center justify-center h-11 rounded-lg border border-red-300 text-red-600 hover:bg-red-50 disabled:opacity-50 disabled:cursor-not-allowed font-subhead font-bold text-sm transition-colors ${NEW_DANGER}`}
        >
          Reject
        </button>
      ) : (
        <form
          action={rejectAction}
          className="space-y-3 border border-red-200 rounded-lg p-4 bg-red-50 look-new:rounded-none look-new:border-0 look-new:bg-white look-new:p-0"
        >
          <input type="hidden" name="listing_id" value={listingId} />
          <div>
            <label
              htmlFor="reject-reason"
              className={`block font-subhead text-sm font-semibold text-red-800 mb-1 look-new:mb-2 ${NEW_LABEL}`}
            >
              Rejection Reason{' '}
              <span aria-hidden="true" className="look-new:hidden">
                *
              </span>
            </label>
            <select
              aria-label="Preset rejection reason"
              className={`w-full mb-2 px-3 py-2 rounded-lg border border-red-300 bg-white font-body text-sm text-brand-black focus:outline-none focus:ring-2 focus:ring-red-400/40 ${NEW_FIELD}`}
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
              className={`w-full px-3 py-2 rounded-lg border border-red-300 bg-white font-body text-sm text-brand-black placeholder:text-charcoal-faint focus:outline-none focus:ring-2 focus:ring-red-400/40 resize-none look-new:placeholder:text-charcoal ${NEW_FIELD}`}
            />
            <p className="font-body text-xs text-charcoal-soft mt-0.5 text-right look-new:font-subhead look-new:text-[13px] look-new:tabular-nums look-new:text-charcoal">
              {rejectReason.length}/500
            </p>
          </div>
          <div className="flex gap-2 look-new:flex-wrap">
            <button
              type="submit"
              disabled={isRejecting || !rejectReason.trim()}
              className={`flex-1 inline-flex items-center justify-center gap-2 h-10 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-subhead font-bold text-sm transition-colors ${NEW_DANGER}`}
            >
              {isRejecting && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              {isRejecting ? 'Rejecting…' : 'Confirm Rejection'}
            </button>
            <button
              type="button"
              onClick={() => setShowRejectForm(false)}
              className={`px-4 h-10 rounded-lg border border-charcoal/20 text-charcoal-soft hover:text-brand-black font-subhead text-sm transition-colors ${NEW_SECONDARY}`}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
