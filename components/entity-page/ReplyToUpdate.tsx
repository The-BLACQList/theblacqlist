'use client'

import { useActionState, useId, useState } from 'react'
import Link from 'next/link'

import { BTN_PRIMARY, BTN_SECONDARY, TEXT_LINK } from '@/components/signed-in/member/look'
import {
  submitReviewResponse,
  type ReviewResponseState,
} from '@/lib/actions/owner/submitReviewResponse'

const REPLY_MAX = 2000
const initial: ReviewResponseState = {}

/**
 * Ticket 478: the owner's one reply to a member's update. A white panel, so it
 * reads the same on the light pages and on the dark full layout. On a Free page
 * it says replying comes with Starter before anything is typed.
 */
export function ReplyToUpdate({
  reviewId,
  updateId,
  listingId,
  heading,
  date,
  text,
  canReply,
}: {
  reviewId: string
  updateId: string
  listingId: string
  /** "Update from Jasmine". */
  heading: string
  date: string
  text: string
  canReply: boolean
}) {
  const [open, setOpen] = useState(false)
  const [state, action, pending] = useActionState(submitReviewResponse, initial)
  const boxId = useId()

  if (state.success) {
    return (
      <p
        role="status"
        className="rounded-xl bg-[#E3F0E8] px-4 py-3 font-body text-base text-[#11633C]"
      >
        Your reply is live.
      </p>
    )
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={`site-ui ${BTN_SECONDARY} self-start`}>
        Reply to This Update
      </button>
    )
  }

  const panel = 'site-ui flex flex-col gap-3 rounded-xl border border-charcoal/15 bg-white p-4 text-ink'

  if (!canReply) {
    return (
      <div role="status" className={panel}>
        <span className="font-body text-base">Replying comes with Starter.</span>
        <span className="flex flex-wrap gap-x-5 gap-y-1">
          <Link href={`/dashboard/upgrade?page=${listingId}`} className={TEXT_LINK}>
            See Starter
          </Link>
          <button type="button" onClick={() => setOpen(false)} className={TEXT_LINK}>
            Cancel
          </button>
        </span>
      </div>
    )
  }

  return (
    <form action={action} className={panel}>
      <input type="hidden" name="review_id" value={reviewId} />
      <input type="hidden" name="update_id" value={updateId} />
      <input type="hidden" name="listing_id" value={listingId} />
      <div className="flex flex-col gap-1">
        <span className="font-subhead text-sm text-charcoal-soft">
          <span className="font-semibold text-ink">{heading}</span> · {date}
        </span>
        <span className="whitespace-pre-line font-body text-base">{text}</span>
      </div>
      <label htmlFor={boxId} className="font-subhead text-base font-semibold">
        Your Reply
      </label>
      <textarea
        id={boxId}
        name="response"
        required
        autoFocus
        maxLength={REPLY_MAX}
        rows={4}
        aria-describedby={`${boxId}-note`}
        className="w-full resize-y rounded-xl border border-[#85838A] bg-white px-3 py-2.5 font-body text-base text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-ink"
      />
      <span id={`${boxId}-note`} className="font-body text-sm text-charcoal-soft">
        Everyone can see your reply.
      </span>
      {state.error && (
        <span role="alert" className="font-body text-base text-[#B42318]">
          {state.error}
        </span>
      )}
      <span className="flex flex-wrap gap-3">
        <button type="submit" disabled={pending} className={`${BTN_PRIMARY} disabled:opacity-60`}>
          {pending ? 'Posting…' : 'Post Reply'}
        </button>
        <button type="button" onClick={() => setOpen(false)} className={BTN_SECONDARY}>
          Cancel
        </button>
      </span>
    </form>
  )
}
