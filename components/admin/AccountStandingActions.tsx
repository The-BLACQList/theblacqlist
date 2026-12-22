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
import { NEW_APPROVE, NEW_DANGER, NEW_ERROR, NEW_FIELD, NEW_LABEL, NEW_SECONDARY } from '@/components/admin/refresh/buttons'
import { Words } from '@/components/admin/refresh/form'

/**
 * Ticket 303. The admin's Restrict, Ban, Lift and Appeal Received controls on
 * /admin/users/[id]. Nothing here happens on its own: every action is a person
 * on our team pressing a button, with a reason and a note.
 */

type Action = (prev: StandingActionState, formData: FormData) => Promise<StandingActionState>

const FIELD = `w-full rounded-lg border border-charcoal/15 bg-white px-3 py-2 font-body text-sm text-brand-black focus:outline-none focus:ring-2 focus:ring-amber-gold/40 ${NEW_FIELD}`
const LABEL = `block font-subhead text-xs font-semibold text-charcoal-soft mb-1 ${NEW_LABEL}`

/** A form's error. Success shows once, above the forms (see `notice`). */
function Result({ state }: { state: StandingActionState }) {
  if (!state || !('error' in state)) return null
  return (
    <p role="alert" className={`font-body text-sm text-red-700 ${NEW_ERROR}`}>
      {state.error}
    </p>
  )
}

function SubmitButton({
  pending,
  label,
  danger,
  look,
  disabled = false,
}: {
  pending: boolean
  label: string
  danger?: boolean
  /** The new look's button: one Primary on the card (rule 11), Danger as an outline (rule 9). */
  look: string
  disabled?: boolean
}) {
  return (
    <button
      type="submit"
      disabled={pending || disabled}
      className={cn(
        'inline-flex items-center gap-2 h-10 px-5 rounded-full font-subhead font-bold text-sm transition-colors disabled:opacity-50',
        danger ? 'bg-red-700 text-white hover:bg-red-800' : 'bg-brand-black text-white hover:bg-charcoal',
        look
      )}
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
          What Happened<Words today=" (Admins Only)"> · Admins Only</Words>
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
      <p
        className={`font-body text-sm text-charcoal-soft look-new:text-base look-new:text-charcoal`}
      >
        {disabledReason}
      </p>
    )
  }

  return (
    <div className="space-y-6">
      {notice && (
        <p
          role="status"
          className={`font-body text-sm text-green-700 look-new:font-subhead look-new:text-base look-new:font-semibold look-new:text-ink`}
        >
          {notice}
        </p>
      )}
      {status === null && (
        <section aria-labelledby="restrict-h" className="space-y-3">
          <h3
            id="restrict-h"
            className="font-headline text-sm text-brand-black look-new:font-subhead look-new:text-base look-new:font-semibold"
          >
            Restrict Account
          </h3>
          <p
            className={`font-body text-xs text-charcoal-soft look-new:text-base look-new:text-charcoal`}
          >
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
                <SubmitButton pending={pending} label="Restrict Account" look={NEW_DANGER} />
              </>
            )}
          </StandingForm>
        </section>
      )}

      {status !== 'banned' && (
        <section
          aria-labelledby="ban-h"
          className={`space-y-3 rounded-lg border border-red-200 bg-red-50/40 p-4 look-new:rounded-none look-new:border-0 look-new:border-t look-new:border-[#E7E6EB] look-new:bg-transparent look-new:px-0 look-new:pb-0 look-new:pt-6`}
        >
          <h3
            id="ban-h"
            className="font-headline text-sm text-red-800 look-new:font-subhead look-new:text-base look-new:font-semibold look-new:text-ink"
          >
            Ban Account
          </h3>
          <p
            className={`font-body text-xs text-charcoal-soft look-new:text-base look-new:text-charcoal`}
          >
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
                  danger
                  look={NEW_DANGER}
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
            className="font-headline text-sm text-brand-black look-new:font-subhead look-new:text-base look-new:font-semibold"
          >
            Run the Ban Steps Again
          </h3>
          <p
            className={`font-body text-xs text-charcoal-soft look-new:text-base look-new:text-charcoal`}
          >
            <Words today="Use this if a ban step failed (sign-in block, sign-out or plan cancel). No new email is sent.">
              Use this if the sign-in block, the sign-out or the plan cancel failed. No new email is
              sent.
            </Words>
          </p>
          <StandingForm action={withNotice(banAccountAction)} userId={userId} queueId={queueId}>
            {(pending, state) => (
              <>
                <input type="hidden" name="reason_code" value="other" />
                <input type="hidden" name="note" value="Ban steps run again" />
                <input type="hidden" name="confirm" value={BAN_CONFIRM_WORD} />
                <Result state={state} />
                <SubmitButton pending={pending} label="Run Again" look={NEW_SECONDARY} />
              </>
            )}
          </StandingForm>
        </section>
      )}

      {status !== null && appealOpen && (
        <section aria-labelledby="appeal-h" className="space-y-3">
          <h3
            id="appeal-h"
            className="font-headline text-sm text-brand-black look-new:font-subhead look-new:text-base look-new:font-semibold"
          >
            Appeal Received
          </h3>
          <p
            className={`font-body text-xs text-charcoal-soft look-new:text-base look-new:text-charcoal`}
          >
            Press this when their reply arrives in the support inbox. They get one appeal.
          </p>
          <StandingForm action={withNotice(appealReceivedAction)} userId={userId} queueId={null}>
            {(pending, state) => (
              <>
                <Result state={state} />
                <SubmitButton pending={pending} label="Log Appeal" look={NEW_SECONDARY} />
              </>
            )}
          </StandingForm>
        </section>
      )}

      {status !== null && (
        <section aria-labelledby="lift-h" className="space-y-3">
          <h3
            id="lift-h"
            className="font-headline text-sm text-brand-black look-new:font-subhead look-new:text-base look-new:font-semibold"
          >
            Lift {status === 'banned' ? 'Ban' : 'Restriction'}
          </h3>
          <p
            className={`font-body text-xs text-charcoal-soft look-new:text-base look-new:text-charcoal`}
          >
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
                    Why<Words today=" (Admins Only)"> · Admins Only</Words>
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
                  look={NEW_APPROVE}
                />
              </>
            )}
          </StandingForm>
        </section>
      )}
    </div>
  )
}
