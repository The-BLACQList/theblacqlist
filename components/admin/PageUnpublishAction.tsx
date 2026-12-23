'use client'

// Ticket 284: hide a live Page, or put back one an admin hid. Both take two
// steps, like JobUnpublishAction: the first click opens a form, and only
// Confirm changes anything.

import { useActionState, useEffect, useRef, useState } from 'react'
import { AlertCircle, AlertTriangle, CheckCircle, Loader2 } from 'lucide-react'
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
import {
  putBackPageAction,
  unpublishPageAction,
  type PageHideState,
} from '@/lib/actions/admin/unpublishPage'
import { PAGE_HIDE_NOTE_MAX, PAGE_HIDE_REASONS } from '@/lib/admin/pageHide'

/** What the confirm step says about money. */
export type PagePlanNotice =
  | { kind: 'none' }
  | { kind: 'paid'; plan: string }
  | { kind: 'unknown' }

const FIELD = `w-full border font-body placeholder:text-charcoal-soft focus:outline-none focus:ring-2 focus:ring-red-400/40 ${KIT_FIELD}`
const LABEL = `block font-subhead mb-1 ${KIT_LABEL}`

function ErrorNote({ state }: { state: PageHideState }) {
  if (!state || !('error' in state)) return null
  return (
    <div
      role="alert"
      className={`flex items-center gap-2 ${KIT_ALERT}`}
    >
      <AlertCircle className="size-4 text-red-600 shrink-0" aria-hidden="true" />
      <p className={`font-body ${KIT_WORDS}`}>{state.error}</p>
    </div>
  )
}

function DoneNote({ children }: { children: React.ReactNode }) {
  return (
    <div
      className={`flex items-start gap-2 ${KIT_BOX}`}
    >
      <CheckCircle className="size-4 mt-0.5 shrink-0 text-ink" aria-hidden="true" />
      <p className={`font-subhead font-semibold ${KIT_WORDS}`}>{children}</p>
    </div>
  )
}

/** Opening a form moves focus into it; Cancel gives focus back to the button. */
function useConfirmStep<T extends HTMLElement>() {
  const [confirming, setConfirming] = useState(false)
  const openButton = useRef<HTMLButtonElement>(null)
  const firstField = useRef<T>(null)
  const opened = useRef(false)
  useEffect(() => {
    if (confirming) {
      opened.current = true
      firstField.current?.focus()
    } else if (opened.current) {
      openButton.current?.focus()
    }
  }, [confirming])
  return { confirming, setConfirming, openButton, firstField }
}

export interface PageHideInfo {
  /** "Owner Asked", from the hide's audit row. */
  reasonLabel: string
  hiddenOn: string
  note: string | null
  marked: boolean
}

interface PageVisibilityProps {
  listingId: string
  listingName: string
  plan: PagePlanNotice
  /** null while the Page is live; set once an admin has hidden it. */
  hide: PageHideInfo | null
}

/**
 * One component for both states: a success refreshes the page underneath, which
 * swaps the form for the other one, and the message has to outlive that.
 */
export function PageVisibilityAction({ listingId, listingName, plan, hide }: PageVisibilityProps) {
  const [hideState, hideAction, hiding] = useActionState(unpublishPageAction, null)
  const [backState, backAction, puttingBack] = useActionState(putBackPageAction, null)
  const messageRef = useRef<HTMLDivElement>(null)

  const done = hide ? hideState : backState
  const message =
    done && 'success' in done
      ? hide
        ? `${listingName} is hidden. The map can take about an hour to catch up.`
        : `${listingName} is live again. The map can take about an hour to catch up.`
      : null
  // The button that was pressed is gone, so focus goes to what happened.
  useEffect(() => {
    if (message) messageRef.current?.focus()
  }, [message])

  return (
    <div>
      <div
        role="status"
        ref={messageRef}
        tabIndex={-1}
        className={message ? 'mb-3 focus:outline-none' : undefined}
      >
        {message && <DoneNote>{message}</DoneNote>}
      </div>
      {hide ? (
        <PutBackForm
          listingId={listingId}
          hide={hide}
          state={backState}
          action={backAction}
          isPending={puttingBack}
        />
      ) : (
        <UnpublishForm
          listingId={listingId}
          plan={plan}
          state={hideState}
          action={hideAction}
          isPending={hiding}
        />
      )}
    </div>
  )
}

interface FormProps {
  listingId: string
  state: PageHideState
  action: (form: FormData) => void
  isPending: boolean
}

function UnpublishForm({
  listingId,
  plan,
  state,
  action,
  isPending,
}: FormProps & { plan: PagePlanNotice }) {
  const { confirming, setConfirming, openButton, firstField } = useConfirmStep<HTMLSelectElement>()
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  const [mark, setMark] = useState(false)

  return (
    <div className="space-y-3">
      <p className="font-body text-base text-charcoal">
        This Page is live. Unpublishing hides it from the site, search and the map and keeps its
        content. The owner can&apos;t put it back up; they see &ldquo;Taken Down&rdquo; with the
        support address.
      </p>

      <ErrorNote state={state} />

      {!confirming ? (
        <button
          ref={openButton}
          type="button"
          onClick={() => setConfirming(true)}
          className={`w-full font-subhead transition-colors ${KIT_DANGER}`}
        >
          Unpublish Page
        </button>
      ) : (
        <form
          action={action}
          className={`space-y-3 border-red-200 ${KIT_OPEN_FORM}`}
        >
          <input type="hidden" name="listing_id" value={listingId} />

          {plan.kind !== 'none' && (
            <p className={`flex items-start gap-2 font-body ${KIT_WORDS}`}>
              <AlertTriangle className="size-4 mt-0.5 shrink-0" aria-hidden="true" />
              <span>
                {plan.kind === 'paid'
                  ? `This Page is on the ${plan.plan} plan. Unpublishing doesn’t stop billing, and the Page keeps its place in the plan. Cancel in Stripe if it should stop.`
                  : 'We couldn’t check for a paid plan. Unpublishing doesn’t stop billing, so check Stripe.'}
              </span>
            </p>
          )}

          <div>
            <label htmlFor="hide-reason" className={LABEL}>
              Reason
            </label>
            <select
              id="hide-reason"
              ref={firstField}
              name="reason"
              required
              value={reason}
              onChange={(e) => {
                setReason(e.target.value)
                // On by default when the owner asked; the admin can change it.
                setMark(e.target.value === 'owner_asked')
              }}
              className={`${FIELD} h-11`}
            >
              <option value="">Choose a reason</option>
              {PAGE_HIDE_REASONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="hide-note" className={LABEL}>
              Note for the Record
              {reason !== 'other' && (
                <>
                  {' '}
                  <span className="font-normal text-charcoal inline">
                    · Optional
                  </span>
                </>
              )}
            </label>
            <p
              id="hide-note-hint"
              className="font-subhead text-sm text-charcoal mb-2 block"
            >
              Only admins see this. Leave out personal details.
            </p>
            <textarea
              id="hide-note"
              aria-describedby="hide-note-hint"
              name="note"
              rows={3}
              maxLength={PAGE_HIDE_NOTE_MAX}
              required={reason === 'other'}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Only admins see this. Leave out personal details."
              className={`${FIELD} resize-none placeholder:text-transparent`}
            />
          </div>

          <label
            className={`flex items-start gap-2 min-h-11 py-1 font-body ${KIT_WORDS}`}
          >
            <input
              type="checkbox"
              name="do_not_re_add"
              checked={mark}
              onChange={(e) => setMark(e.target.checked)}
              className="mt-0.5 size-5 shrink-0 accent-[#1D1C1D]"
            />
            <span>
              <span className="block font-subhead font-semibold">Do Not Re-Add</span>
              Seed scripts skip this business, and reviewers see a warning if it&apos;s added again.
            </span>
          </label>

          <div className="flex gap-2 flex-wrap">
            <button
              type="submit"
              disabled={isPending}
              className={`flex-1 disabled:cursor-not-allowed font-subhead transition-colors ${KIT_DANGER}`}
            >
              {isPending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              {isPending ? 'Unpublishing…' : 'Confirm Unpublish'}
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              disabled={isPending}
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

function PutBackForm({
  listingId,
  hide,
  state,
  action,
  isPending,
}: FormProps & { hide: PageHideInfo }) {
  const { confirming, setConfirming, openButton, firstField } =
    useConfirmStep<HTMLTextAreaElement>()
  const [reason, setReason] = useState('')

  return (
    <div className="space-y-3">
      <div
        className={`space-y-1 font-body ${KIT_BOX} ${KIT_WORDS}`}
      >
        <p>
          Hidden on {hide.hiddenOn}. Reason: <strong>{hide.reasonLabel}</strong>.
        </p>
        {hide.note && <p className="whitespace-pre-wrap break-words">{hide.note}</p>}
        {hide.marked && <p>Marked Do Not Re-Add. Putting the Page back clears the mark.</p>}
      </div>

      <ErrorNote state={state} />

      {!confirming ? (
        <button
          ref={openButton}
          type="button"
          onClick={() => setConfirming(true)}
          className={`w-full font-subhead transition-colors ${KIT_SECONDARY}`}
        >
          Put Back
        </button>
      ) : (
        <form
          action={action}
          className={`space-y-3 border-charcoal/15 ${KIT_OPEN_FORM}`}
        >
          <input type="hidden" name="listing_id" value={listingId} />
          <div>
            <label
              htmlFor="put-back-reason"
              className={`block font-subhead mb-1 ${KIT_LABEL}`}
            >
              Reason
            </label>
            <p
              id="put-back-hint"
              className="font-subhead text-sm text-charcoal mb-2 block"
            >
              Why it’s going back up. Only admins see this.
            </p>
            <textarea
              id="put-back-reason"
              aria-describedby="put-back-hint"
              ref={firstField}
              name="reason"
              rows={3}
              maxLength={PAGE_HIDE_NOTE_MAX}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Why it’s going back up. Only admins see this."
              className={`w-full border font-body focus:outline-none focus:ring-2 focus:ring-charcoal/30 resize-none placeholder:text-transparent ${KIT_FIELD}`}
            />
          </div>
          <div className="flex gap-2 flex-wrap">
            <button
              type="submit"
              disabled={isPending}
              className={`flex-1 disabled:cursor-not-allowed font-subhead transition-colors ${KIT_APPROVE}`}
            >
              {isPending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              {isPending ? 'Putting Back…' : 'Confirm Put Back'}
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              disabled={isPending}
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
