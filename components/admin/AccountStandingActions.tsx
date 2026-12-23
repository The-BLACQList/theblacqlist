'use client'

import { useActionState, useState } from 'react'
import { Loader2 } from 'lucide-react'
import {
  appealReceivedAction,
  banAccountAction,
  liftStandingAction,
  restrictAccountAction,
  type StandingActionState,
} from '@/lib/actions/admin/accountStanding'
import {
  BAN_CONFIRM_WORD,
  NOTE_MAX,
  STANDING_REASON_CODES,
  STANDING_REASON_LABELS,
  type StandingStatus,
} from '@/lib/account/standingRules'
import { cn } from '@/lib/utils'
import { KIT_APPROVE, KIT_DANGER, KIT_ERROR, KIT_FIELD, KIT_LABEL, KIT_SECONDARY } from '@/components/admin/refresh/buttons'

/**
 * Ticket 303. The admin's Restrict, Ban, Lift and Appeal Received controls on
 * /admin/users/[id]. Nothing here happens on its own: every action is a person
 * on our team pressing a button, with a reason and a note.
 */

type Action = (prev: StandingActionState, formData: FormData) => Promise<StandingActionState>

const FIELD = `w-full border font-body focus:outline-none focus:ring-2 focus:ring-amber-gold/40 ${KIT_FIELD}`
const LABEL = `block font-subhead mb-1 ${KIT_LABEL}`

/** A form's error. Success shows once, above the forms (see `notice`). */
function Result({ state }: { state: StandingActionState }) {
  if (!state || !('error' in state)) return null
  return (
    <p role="alert" className={KIT_ERROR}>
      {state.error}
    </p>
  )
}

function SubmitButton({
  pending,
  label,
  look,
  disabled = false,
}: {
  pending: boolean
  label: string
  /** One Primary on the card (rule 11), Danger as an outline (rule 9). */
  look: string
  disabled?: boolean
}) {
  return (
    <button
      type="submit"
      disabled={pending || disabled}
      className={cn('font-subhead transition-colors', look)}
    >
      {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
      {label}
    </button>
  )
}

function ReasonAndNote({ idPrefix }: { idPrefix: string }) {
  return (
    <>
      <div>
        <label htmlFor={`${idPrefix}-reason`} className={LABEL}>
          Reason
        </label>
        <select id={`${idPrefix}-reason`} name="reason_code" required defaultValue="" className={FIELD}>
          <option value="" disabled>
            Choose a Reason
          </option>
          {STANDING_REASON_CODES.map((code) => (
            <option key={code} value={code}>
              {STANDING_REASON_LABELS[code]}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={`${idPrefix}-note`} className={LABEL}>
          What Happened · Admins Only
        </label>
        <textarea
          id={`${idPrefix}-note`}
          name="note"
          required
          rows={3}
          maxLength={NOTE_MAX}
          className={cn(FIELD, 'resize-y')}
        />
      </div>
    </>
  )
}

function StandingForm({
  action,
  userId,
  queueId,
  children,
}: {
  action: Action
  userId: string
  queueId: string | null
  children: (pending: boolean, state: StandingActionState) => React.ReactNode
}) {
  const [state, formAction, pending] = useActionState(action, null)
  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="user_id" value={userId} />
      {queueId && <input type="hidden" name="queue_id" value={queueId} />}
      {children(pending, state)}
    </form>
  )
}

export function AccountStandingActions({
  userId,
  status,
  appealOpen,
  queueId,
  disabledReason,
}: {
  userId: string
  status: StandingStatus | null
  /** True while the 14 days are open and no appeal is logged yet. */
  appealOpen: boolean
  queueId: string | null
  /** Set when this account can't be acted on here (yourself, another admin). */
  disabledReason: string | null
}) {
  const [confirm, setConfirm] = useState('')
  // A successful Restrict, Ban or Lift changes the standing, and the refreshed
  // page swaps the form that was pressed for another one, so that form's own
  // result line is gone before anyone sees it. The last success is kept here,
  // above the forms, so the admin always sees it worked and an email went out.
  const [notice, setNotice] = useState<string | null>(null)
  const withNotice =
    (action: Action): Action =>
    async (prev, formData) => {
      const result = await action(prev, formData)
      setNotice(result && 'success' in result ? result.message : null)
      return result
    }

  if (disabledReason) {
    return (
      <p className="font-body text-base text-charcoal">
        {disabledReason}
      </p>
    )
  }

  return (
    <div className="space-y-6">
      {notice && (
        <p
          role="status"
          className="font-subhead text-base font-semibold text-ink"
        >
          {notice}
        </p>
      )}
      {status === null && (
        <section aria-labelledby="restrict-h" className="space-y-3">
          <h3
            id="restrict-h"
            className="text-brand-black font-subhead text-base font-semibold"
          >
            Restrict Account
          </h3>
          <p className="font-body text-base text-charcoal">
            They can&apos;t post anything new. Their pages stay up but leave Discover and search.
            They get an email with the reason and 14 days to appeal.
          </p>
          <StandingForm
            action={withNotice(restrictAccountAction)}
            userId={userId}
            queueId={queueId}
          >
            {(pending, state) => (
              <>
                <ReasonAndNote idPrefix="restrict" />
                <Result state={state} />
                <SubmitButton pending={pending} label="Restrict Account" look={KIT_DANGER} />
              </>
            )}
          </StandingForm>
        </section>
      )}

      {status !== 'banned' && (
        <section
          aria-labelledby="ban-h"
          className="space-y-3 rounded-none border-0 border-t border-[#E7E6EB] bg-transparent px-0 pb-0 pt-6"
        >
          <h3
            id="ban-h"
            className="font-subhead text-base font-semibold text-ink"
          >
            Ban Account
          </h3>
          <p className="font-body text-base text-charcoal">
            They can&apos;t sign in and are signed out everywhere. Every page, review, reply and
            message they posted is hidden, and their pages can&apos;t be added again. Their paid
            plan is cancelled with no refund. Their data is kept as evidence.
          </p>
          <StandingForm action={withNotice(banAccountAction)} userId={userId} queueId={queueId}>
            {(pending, state) => (
              <>
                <ReasonAndNote idPrefix="ban" />
                <div>
                  <label htmlFor="ban-confirm" className={LABEL}>
                    Type {BAN_CONFIRM_WORD} to Confirm
                  </label>
                  <input
                    id="ban-confirm"
                    name="confirm"
                    autoComplete="off"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    className={FIELD}
                  />
                </div>
                <Result state={state} />
                <SubmitButton
                  pending={pending}
                  disabled={confirm.trim() !== BAN_CONFIRM_WORD}
                  label="Ban Account"
                  look={KIT_DANGER}
                />
              </>
            )}
          </StandingForm>
        </section>
      )}

      {status === 'banned' && (
        <section aria-labelledby="reban-h" className="space-y-3">
          <h3
            id="reban-h"
            className="text-brand-black font-subhead text-base font-semibold"
          >
            Run the Ban Steps Again
          </h3>
          <p className="font-body text-base text-charcoal">
              Use this if the sign-in block, the sign-out or the plan cancel failed. No new email is
              sent.
          </p>
          <StandingForm action={withNotice(banAccountAction)} userId={userId} queueId={queueId}>
            {(pending, state) => (
              <>
                <input type="hidden" name="reason_code" value="other" />
                <input type="hidden" name="note" value="Ban steps run again" />
                <input type="hidden" name="confirm" value={BAN_CONFIRM_WORD} />
                <Result state={state} />
                <SubmitButton pending={pending} label="Run Again" look={KIT_SECONDARY} />
              </>
            )}
          </StandingForm>
        </section>
      )}

      {status !== null && appealOpen && (
        <section aria-labelledby="appeal-h" className="space-y-3">
          <h3
            id="appeal-h"
            className="text-brand-black font-subhead text-base font-semibold"
          >
            Appeal Received
          </h3>
          <p className="font-body text-base text-charcoal">
            Press this when their reply arrives in the support inbox. They get one appeal.
          </p>
          <StandingForm action={withNotice(appealReceivedAction)} userId={userId} queueId={null}>
            {(pending, state) => (
              <>
                <Result state={state} />
                <SubmitButton pending={pending} label="Log Appeal" look={KIT_SECONDARY} />
              </>
            )}
          </StandingForm>
        </section>
      )}

      {status !== null && (
        <section aria-labelledby="lift-h" className="space-y-3">
          <h3
            id="lift-h"
            className="text-brand-black font-subhead text-base font-semibold"
          >
            Lift {status === 'banned' ? 'Ban' : 'Restriction'}
          </h3>
          <p className="font-body text-base text-charcoal">
            {status === 'banned'
              ? 'They can sign in and post again. Hidden pages, reviews, replies and messages stay hidden; put pages back one at a time.'
              : 'They can post again and their pages come back to Discover and search.'}{' '}
            They get an email.
          </p>
          <StandingForm action={withNotice(liftStandingAction)} userId={userId} queueId={null}>
            {(pending, state) => (
              <>
                <div>
                  <label htmlFor="lift-note" className={LABEL}>
                    Why · Admins Only
                  </label>
                  <textarea
                    id="lift-note"
                    name="note"
                    required
                    rows={2}
                    maxLength={NOTE_MAX}
                    className={cn(FIELD, 'resize-y')}
                  />
                </div>
                <Result state={state} />
                <SubmitButton
                  pending={pending}
                  label={status === 'banned' ? 'Lift Ban' : 'Lift Restriction'}
                  look={KIT_APPROVE}
                />
              </>
            )}
          </StandingForm>
        </section>
      )}
    </div>
  )
}
