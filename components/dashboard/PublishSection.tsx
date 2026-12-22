'use client'

import { useActionState, useEffect } from 'react'
import Link from 'next/link'
import { Loader2, CheckCircle, AlertCircle, Globe, EyeOff, Clock } from 'lucide-react'
import {
  updateListingStatusAction,
  type UpdateListingStatusState,
} from '@/lib/actions/dashboard/updateListingStatus'
import {
  submitListingForReviewAction,
  type SubmitForReviewState,
} from '@/lib/actions/listings/submitListingForReview'
import { useProfileSave } from '@/components/listings/finish/ProfileSave'
import type { JobPriceLine } from '@/lib/listings/jobPriceLine'
import { SUPPORT_EMAIL } from '@/lib/email/support'

interface Props {
  listingId: string
  status: string
  trustTier: string
  /**
   * `job` and `event` listings are created by `/add-job` and `/add-event`, which
   * leave them `draft` + `unclaimed`. Before this prop existed they fell into the
   * unsubmitted branch below and were pointed at `/add-business` — a flow that
   * cannot submit them — so they could never reach moderation at all. They get a
   * real submit button instead.
   */
  entityType?: string
  /**
   * The owner's included-job-posting position, resolved server-side by the edit
   * page (E-2 Model C). Present only for a draft job that would actually be
   * charged or spend an allowance — absent when the feature is off, when the
   * listing is grandfathered, or when it is already covered by a purchase.
   *
   * ⚠ Display only. Every one of these values is re-derived server-side in
   * `submitListingForReviewAction` before anything is granted or charged; a
   * tampered prop changes the sentence and nothing else.
   *
   * The same line /add-job shows (ticket 273), so the two never tell an owner
   * different things about one posting.
   */
  jobPrice?: JobPriceLine
  /**
   * The event is over, so the nightly sweep unpublished it (ticket 106). It gets
   * no Taken Down card: nobody took it down.
   */
  eventOver?: boolean
}

export function PublishSection({
  listingId,
  status: initialStatus,
  trustTier,
  entityType,
  jobPrice,
  eventOver = false,
}: Props) {
  // Inside the finish view, publishing or sending for review saves every
  // changed card first (ticket 140). A failed save stops here; the save bar
  // says which card and moves focus to it. Unpublish needs no save.
  const profile = useProfileSave()
  const [state, formAction, isPending] = useActionState(
    async (prev: UpdateListingStatusState, form: FormData) => {
      if (form.get('action') === 'publish' && profile && !(await profile.saveAll())) return prev
      return updateListingStatusAction(prev, form)
    },
    null
  )
  const [submitState, submitAction, isSubmitting] = useActionState(
    async (prev: SubmitForReviewState, form: FormData) => {
      if (profile && !(await profile.saveAll())) return prev
      return submitListingForReviewAction(prev, form)
    },
    null
  )

  // A job posting that needs paying for comes back with a Stripe Checkout URL
  // rather than a success. Nothing has been written at this point — the listing
  // only advances once the webhook confirms the payment.
  useEffect(() => {
    if (submitState && 'requiresPayment' in submitState) {
      window.location.href = submitState.checkoutUrl
    }
  }, [submitState])

  // The server found a charge this page hadn't shown: show it, and only then can
  // the next press go to checkout (ticket 273).
  const priceCheck = submitState !== null && 'confirmPrice' in submitState
  const price = priceCheck ? submitState.priceLine : jobPrice

  const submitted = submitState !== null && 'success' in submitState

  const currentStatus =
    state && 'success' in state ? state.status : submitted ? 'pending' : initialStatus

  const isSelfSubmittable = entityType === 'job' || entityType === 'event'

  const isPublished = currentStatus === 'published'
  const isPending_ = currentStatus === 'pending'
  const isDraftReviewable = currentStatus === 'draft' && trustTier !== 'unclaimed'
  const isDraftSelfSubmit =
    currentStatus === 'draft' && trustTier === 'unclaimed' && isSelfSubmittable
  const isDraftUnsubmitted =
    currentStatus === 'draft' && trustTier === 'unclaimed' && !isSelfSubmittable
  // Tickets 235 + 284: an admin took a live job or Page down. The owner can't
  // move it back themselves (the listings guard refuses any move out of
  // 'unpublished'), so the card says what happened and who to ask instead of
  // showing nothing. An event that ended is 'unpublished' too, and just says so.
  const isEnded = currentStatus === 'unpublished' && entityType === 'event' && eventOver
  const isTakenDown = currentStatus === 'unpublished' && !isEnded

  return (
    <div className="rounded-xl border border-charcoal/10 bg-white">
      <div className="px-5 py-4 border-b border-charcoal/8">
        <h2 className="font-headline text-base text-brand-black">Visibility</h2>
        <p className="font-body text-xs text-charcoal-soft mt-0.5">
          Control whether your listing is visible to the public.
        </p>
      </div>

      <div className="px-5 py-4 space-y-4">
        {/* Current status indicator */}
        <div className="flex items-center gap-2">
          {isPublished && (
            <>
              <Globe className="size-4 text-green-600 shrink-0" aria-hidden="true" />
              <span className="font-subhead text-sm font-semibold text-green-700">Published</span>
              <span className="font-body text-xs text-charcoal-soft">· visible to everyone</span>
            </>
          )}
          {isPending_ && (
            <>
              <Clock className="size-4 text-amber-600 shrink-0" aria-hidden="true" />
              <span className="font-subhead text-sm font-semibold text-amber-700">
                Under review
              </span>
            </>
          )}
          {(isDraftReviewable || isDraftUnsubmitted || isDraftSelfSubmit) && (
            <>
              <EyeOff className="size-4 text-charcoal-faint shrink-0" aria-hidden="true" />
              <span className="font-subhead text-sm font-semibold text-charcoal-soft">Draft</span>
              <span className="font-body text-xs text-charcoal-faint">
                · not visible to the public
              </span>
            </>
          )}
          {isEnded && (
            <>
              <Clock className="size-4 text-charcoal-soft shrink-0" aria-hidden="true" />
              <span className="font-subhead text-sm font-semibold text-charcoal-soft">Ended</span>
              <span className="font-body text-xs text-charcoal-soft">
                · not visible to the public
              </span>
            </>
          )}
          {isTakenDown && (
            <>
              <EyeOff className="size-4 text-charcoal-soft shrink-0" aria-hidden="true" />
              <span className="font-subhead text-sm font-semibold text-charcoal-soft">
                Taken Down
              </span>
            </>
          )}
        </div>

        {isTakenDown && (
          <p className="font-body text-sm text-charcoal-soft leading-relaxed">
            {entityType === 'job'
              ? 'Our team took this job off the job board, so it isn’t visible to the public.'
              : `Our team took this ${entityType === 'event' ? 'event' : 'Page'} down, so it isn’t visible to the public.`}{' '}
            Questions? Email{' '}
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="font-semibold text-brand-black underline underline-offset-2"
            >
              {SUPPORT_EMAIL}
            </a>
            .
          </p>
        )}

        {/* Pending — read-only message */}
        {isPending_ && (
          <p className="font-body text-sm text-charcoal-soft leading-relaxed">
            Your listing is being reviewed by The BLACQList team. This typically takes 3–5 business
            days. You&apos;ll receive an email when it&apos;s approved.
          </p>
        )}

        {/* Draft business — submit for review here, or finish the page first (ticket 126) */}
        {isDraftUnsubmitted && (
          <p className="font-body text-sm text-charcoal-soft leading-relaxed">
            This page hasn&apos;t been sent for review yet. Send it and The BLACQList team will
            review it before it goes live. Want to add more first?{' '}
            <Link
              href={`/add-business/finish/${listingId}`}
              className="font-semibold text-amber hover:text-light-gold underline underline-offset-2"
            >
              Finish your page
            </Link>
          </p>
        )}

        {/* Draft job/event — submit for review directly */}
        {isDraftSelfSubmit && (
          <p className="font-body text-sm text-charcoal-soft leading-relaxed">
            This {entityType === 'job' ? 'job' : 'event'} hasn&apos;t been submitted for review yet.
            Submit it and The BLACQList team will review it before it goes live.
          </p>
        )}
        {isDraftSelfSubmit && price && (
          <p
            role={priceCheck ? 'alert' : undefined}
            className="font-body text-sm text-charcoal-soft leading-relaxed"
          >
            {priceCheck && `${submitState.notice} `}
            {price.text}
            {price.kind === 'paid' && ' Submitting takes you to checkout.'}
            {price.noAllowance && (
              <>
                {' '}
                <Link href="/dashboard/upgrade" className="underline hover:text-brand-black">
                  Growth and Premium plans include free postings
                </Link>
                .
              </>
            )}
          </p>
        )}

        {(isDraftSelfSubmit || isDraftUnsubmitted) && (
          <>
            {submitState && 'error' in submitState && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-lg bg-red-50 border border-red-200 px-3 py-2"
              >
                <AlertCircle className="size-4 text-red-500 shrink-0" aria-hidden="true" />
                <p className="font-body text-sm text-red-700">{submitState.error}</p>
              </div>
            )}
            <form action={submitAction}>
              <input type="hidden" name="listing_id" value={listingId} />
              {price?.kind === 'paid' && <input type="hidden" name="charge_shown" value="1" />}
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-2 h-9 px-5 rounded-lg bg-amber-gold text-brand-black font-subhead font-bold text-sm hover:bg-light-gold disabled:opacity-50 disabled:cursor-not-allowed transition-colors look-new:bg-ground look-new:text-white look-new:hover:bg-ink look-new:h-11"
              >
                {isSubmitting && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
                {isSubmitting ? 'Submitting…' : (price?.button ?? 'Submit for Review')}
              </button>
            </form>
          </>
        )}

        {/* Action feedback */}
        {state && 'error' in state && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-lg bg-red-50 border border-red-200 px-3 py-2"
          >
            <AlertCircle className="size-4 text-red-500 shrink-0" aria-hidden="true" />
            <p className="font-body text-sm text-red-700">{state.error}</p>
          </div>
        )}
        {state && 'success' in state && (
          <div className="flex items-center gap-2 rounded-lg bg-green-50 border border-green-200 px-3 py-2">
            <CheckCircle className="size-4 text-green-600 shrink-0" aria-hidden="true" />
            <p className="font-body text-sm text-green-700">
              {state.status === 'published' ? 'Your listing is now live.' : 'Listing unpublished.'}
            </p>
          </div>
        )}

        {/* Publish action */}
        {isDraftReviewable && (
          <form action={formAction}>
            <input type="hidden" name="listing_id" value={listingId} />
            <input type="hidden" name="action" value="publish" />
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex items-center gap-2 h-9 px-5 rounded-lg bg-amber-gold text-brand-black font-subhead font-bold text-sm hover:bg-light-gold disabled:opacity-50 disabled:cursor-not-allowed transition-colors look-new:bg-ground look-new:text-white look-new:hover:bg-ink look-new:h-11"
            >
              {isPending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              {isPending ? 'Publishing…' : 'Publish Listing'}
            </button>
          </form>
        )}

        {/* Unpublish action */}
        {isPublished && (
          <form action={formAction}>
            <input type="hidden" name="listing_id" value={listingId} />
            <input type="hidden" name="action" value="unpublish" />
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex items-center gap-2 h-9 px-5 rounded-lg border border-charcoal/20 text-charcoal font-subhead font-semibold text-sm hover:border-charcoal/40 hover:text-brand-black disabled:opacity-50 disabled:cursor-not-allowed transition-colors look-new:h-11"
            >
              {isPending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              {isPending ? 'Unpublishing…' : 'Unpublish'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
