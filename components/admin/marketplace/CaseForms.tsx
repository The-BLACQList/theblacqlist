'use client'

import { useEffect, useId, useRef, useState, type ComponentProps } from 'react'

import {
  adminRefundAction,
  decideCaseAction,
  resetDownloadsAction,
  submitEvidenceAction,
  type AdminCaseState,
} from '@/lib/actions/admin/shopCases'
import { NEW_BOX, NEW_WORDS } from '@/components/admin/refresh/buttons'
import { useLookNew } from '@/components/signed-in/LookNew'
import { Choice, HowMuch, amountCheck } from '@/components/signed-in/shop/OrderForms'
import { Field, ShopForm, fieldClass, type FieldErrors } from '@/components/signed-in/shop/ShopForm'
import { ActionForm, INPUT, LABEL, RefundFields } from '@/components/marketplace/orders/ProtectionForms'

// Ticket 228: the buttons on /admin/marketplace/cases. The actions check the
// admin session again and write the audit log.
//
// Ticket 432: in the new look the same fields go through the kit's ShopForm
// (visible hints, one error style, the order in every button's name). Today's
// ActionForm stays for the flag off.

type FormAction = ComponentProps<typeof ActionForm>['action']
// The admin actions return { ok: false, error } where the shared form reads
// { error }; the shapes line up at run time.
const as = (a: unknown) => a as FormAction
type NewAction = ComponentProps<typeof ShopForm>['action']
const asNew = (a: unknown) => a as NewAction

/** Says what is missing from a field that has to be filled in. */
const needs = (fd: FormData, name: string, id: string, message: string): FieldErrors =>
  String(fd.get(name) ?? '').trim() ? {} : { [id]: message }

// A decision closes the case, so the page re-renders without its card and the
// form's own status line goes with it. The result goes to CaseFlash at the top
// of the page instead, which stays (piece 5, as on Product Review).
const FLASH_EVENT = 'shop-case-done'

async function decideAndAnnounce(prev: AdminCaseState, fd: FormData): Promise<AdminCaseState> {
  const state = await decideCaseAction(prev, fd)
  if (state?.ok && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(FLASH_EVENT, { detail: state.message }))
  }
  return state
}

export function CaseFlash() {
  const [message, setMessage] = useState<string | null>(null)
  const ref = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    const onDone = (e: Event) => setMessage((e as CustomEvent<string>).detail)
    window.addEventListener(FLASH_EVENT, onDone)
    return () => window.removeEventListener(FLASH_EVENT, onDone)
  }, [])
  useEffect(() => {
    if (message) ref.current?.scrollIntoView({ block: 'nearest' })
  }, [message])
  if (!message) return null
  return (
    <p
      ref={ref}
      role="status"
      className={`scroll-mt-24 rounded-lg bg-green-50 px-4 py-3 font-body text-sm text-green-800 ${NEW_BOX} ${NEW_WORDS}`}
      data-testid="case-flash"
    >
      {message}
    </p>
  )
}

function WhoPays() {
  return (
    <label className={LABEL}>
      Who Pays
      <select name="seller_pays" defaultValue="true" className={`${INPUT} mt-1 h-11 sm:max-w-xs`}>
        <option value="true">The Shop Pays It Back</option>
        <option value="false">The BLACQList Covers It</option>
      </select>
    </label>
  )
}

function NewWhoPays() {
  const id = useId()
  return (
    <Field id={id} label="Who Pays">
      {(p) => (
        <select
          {...p}
          name="seller_pays"
          defaultValue="true"
          className={`${fieldClass(false)} md:max-w-xs`}
        >
          <option value="true">The Shop Pays It Back</option>
          <option value="false">The BLACQList Covers It</option>
        </select>
      )}
    </Field>
  )
}

interface DecideProps {
  caseId: string
  leftCents: number
  cancel: boolean
  /** The order, read after the button's words. */
  item: string
}

export function DecideCaseForm(props: DecideProps) {
  return useLookNew() ? <NewDecideCaseForm {...props} /> : <PlainDecideCaseForm {...props} />
}

function NewDecideCaseForm({ caseId, leftCents, cancel, item }: DecideProps) {
  const [decision, setDecision] = useState<'refund' | 'no_refund'>('refund')
  const amountId = useId()
  const noteId = useId()
  const refund = decision === 'refund'
  return (
    <ShopForm
      action={asNew(decideAndAnnounce)}
      hidden={{ case_id: caseId }}
      submit={refund ? 'Refund and Close' : 'Close Without a Refund'}
      item={item}
      confirm="Send this decision? Both sides are emailed and it can't be undone."
      note="Both sides are emailed."
      check={(fd) => ({
        ...(refund && !cancel ? amountCheck(amountId)(fd) : {}),
        ...needs(fd, 'note', noteId, 'Say why. Both sides read it.'),
      })}
      testId="decide-case-form"
    >
      {(errors) => (
        <>
          <fieldset className="m-0 grid min-w-0 gap-1 border-0 p-0">
            <legend className="p-0 font-subhead text-base font-semibold text-ink">Decision</legend>
            <Choice
              name="decision"
              value="refund"
              checked={refund}
              onChoose={() => setDecision('refund')}
            >
              Refund the Shopper
            </Choice>
            <Choice
              name="decision"
              value="no_refund"
              checked={!refund}
              onChoose={() => setDecision('no_refund')}
            >
              No Refund
            </Choice>
          </fieldset>
          {refund && (
            <>
              {!cancel && <HowMuch id={amountId} leftCents={leftCents} error={errors[amountId]} />}
              <NewWhoPays />
            </>
          )}
          <Field id={noteId} label="Reason" hint="Both sides see it." error={errors[noteId]}>
            {(p) => (
              <textarea
                {...p}
                name="note"
                required
                maxLength={2000}
                rows={3}
                className={fieldClass(!!errors[noteId])}
              />
            )}
          </Field>
        </>
      )}
    </ShopForm>
  )
}

function PlainDecideCaseForm({ caseId, leftCents, cancel }: DecideProps) {
  const [decision, setDecision] = useState<'refund' | 'no_refund'>('refund')
  return (
    <ActionForm
      action={as(decideAndAnnounce)}
      hidden={{ case_id: caseId }}
      submit={decision === 'refund' ? 'Refund and Close' : 'Close Without a Refund'}
      confirm="Send this decision? Both sides are emailed and it can't be undone."
      testId="decide-case-form"
    >
      <fieldset className="flex flex-wrap gap-4">
        <legend className={LABEL}>Decision</legend>
        <label className="flex items-center gap-2 font-body text-sm text-brand-black">
          <input
            type="radio"
            name="decision"
            value="refund"
            checked={decision === 'refund'}
            onChange={() => setDecision('refund')}
          />
          Refund the Shopper
        </label>
        <label className="flex items-center gap-2 font-body text-sm text-brand-black">
          <input
            type="radio"
            name="decision"
            value="no_refund"
            checked={decision === 'no_refund'}
            onChange={() => setDecision('no_refund')}
          />
          No Refund
        </label>
      </fieldset>
      {decision === 'refund' && (
        <>
          {!cancel && <RefundFields leftCents={leftCents} />}
          <WhoPays />
        </>
      )}
      <label className={LABEL}>
        Reason (Both Sides See It)
        <textarea name="note" required maxLength={2000} rows={3} className={`${INPUT} mt-1`} />
      </label>
    </ActionForm>
  )
}

interface RefundProps {
  partId: string
  leftCents: number
  requestKey: string
  item: string
}

export function AdminRefundForm(props: RefundProps) {
  return useLookNew() ? <NewAdminRefundForm {...props} /> : <PlainAdminRefundForm {...props} />
}

function NewAdminRefundForm({ partId, leftCents, requestKey, item }: RefundProps) {
  const amountId = useId()
  const reasonId = useId()
  return (
    <ShopForm
      action={asNew(adminRefundAction)}
      hidden={{ seller_order_id: partId, request_key: requestKey }}
      submit="Refund"
      item={item}
      quiet
      confirm="Refund the shopper? This can't be undone."
      check={(fd) => ({
        ...amountCheck(amountId)(fd),
        ...needs(fd, 'reason', reasonId, 'Say why, in a few words.'),
      })}
      testId="admin-refund-form"
    >
      {(errors) => (
        <>
          <HowMuch id={amountId} leftCents={leftCents} error={errors[amountId]} />
          <NewWhoPays />
          <Field
            id={reasonId}
            label="Reason"
            hint="Saved in the audit log."
            error={errors[reasonId]}
          >
            {(p) => (
              <input
                {...p}
                name="reason"
                required
                maxLength={300}
                autoComplete="off"
                className={`${fieldClass(!!errors[reasonId])} md:max-w-md`}
              />
            )}
          </Field>
        </>
      )}
    </ShopForm>
  )
}

function PlainAdminRefundForm({ partId, leftCents, requestKey }: RefundProps) {
  return (
    <ActionForm
      action={as(adminRefundAction)}
      hidden={{ seller_order_id: partId, request_key: requestKey }}
      submit="Refund"
      quiet
      confirm="Refund the shopper? This can't be undone."
      testId="admin-refund-form"
    >
      <RefundFields leftCents={leftCents} />
      <WhoPays />
      <label className={LABEL}>
        Reason (Audit Log)
        <input name="reason" required maxLength={300} className={`${INPUT} mt-1`} />
      </label>
    </ActionForm>
  )
}

export function ResetDownloadsForm({ grantId, item }: { grantId: string; item: string }) {
  if (useLookNew())
    return (
      <ShopForm
        action={asNew(resetDownloadsAction)}
        hidden={{ grant_id: grantId }}
        submit="Reset to 0 of 5"
        item={item}
        quiet
        confirm="Reset this download count to 0?"
        testId="reset-downloads-form"
      />
    )
  return (
    <ActionForm
      action={as(resetDownloadsAction)}
      hidden={{ grant_id: grantId }}
      submit="Reset to 0 of 5"
      quiet
      confirm="Reset this download count to 0?"
      testId="reset-downloads-form"
    />
  )
}

interface EvidenceProps {
  disputeId: string
  draft: string
  item: string
}

export function SubmitEvidenceForm(props: EvidenceProps) {
  return useLookNew() ? (
    <NewSubmitEvidenceForm {...props} />
  ) : (
    <PlainSubmitEvidenceForm {...props} />
  )
}

function NewSubmitEvidenceForm({ disputeId, draft, item }: EvidenceProps) {
  const id = useId()
  return (
    <ShopForm
      action={asNew(submitEvidenceAction)}
      hidden={{ dispute_id: disputeId }}
      submit="Send Evidence to the Bank"
      item={item}
      confirm="Send the evidence to Stripe? Stripe takes one submission per dispute."
      note="Stripe takes one submission per dispute."
      check={(fd) => needs(fd, 'summary', id, 'Write a summary for the bank.')}
      testId="submit-evidence-form"
    >
      {(errors) => (
        <Field
          id={id}
          label="Summary for the Bank"
          hint="We add the order record and the shop notes."
          error={errors[id]}
        >
          {(p) => (
            <textarea
              {...p}
              name="summary"
              required
              maxLength={10000}
              rows={6}
              defaultValue={draft}
              className={fieldClass(!!errors[id])}
            />
          )}
        </Field>
      )}
    </ShopForm>
  )
}

function PlainSubmitEvidenceForm({ disputeId, draft }: EvidenceProps) {
  return (
    <ActionForm
      action={as(submitEvidenceAction)}
      hidden={{ dispute_id: disputeId }}
      submit="Send Evidence to the Bank"
      confirm="Send the evidence to Stripe? Stripe takes one submission per dispute."
      testId="submit-evidence-form"
    >
      <label className={LABEL}>
        Summary for the Bank (The Order Record and Shop Notes Are Added)
        <textarea
          name="summary"
          required
          maxLength={10000}
          rows={6}
          defaultValue={draft}
          className={`${INPUT} mt-1`}
        />
      </label>
    </ActionForm>
  )
}
