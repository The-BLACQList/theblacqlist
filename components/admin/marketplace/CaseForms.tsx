'use client'

import { useEffect, useId, useRef, useState, type ComponentProps } from 'react'

import {
  adminRefundAction,
  decideCaseAction,
  resetDownloadsAction,
  submitEvidenceAction,
  type AdminCaseState,
} from '@/lib/actions/admin/shopCases'
import { KIT_BOX, KIT_WORDS } from '@/components/admin/refresh/buttons'
import { Choice, HowMuch, amountCheck } from '@/components/signed-in/shop/OrderForms'
import { Field, ShopForm, fieldClass, type FieldErrors } from '@/components/signed-in/shop/ShopForm'

// Ticket 228: the buttons on /admin/marketplace/cases. The actions check the
// admin session again and write the audit log.
//
// Ticket 432: the fields go through the kit's ShopForm (visible hints, one
// error style, the order in every button's name).

type FormAction = ComponentProps<typeof ShopForm>['action']
// The admin actions return { ok: false, error } where the shared form reads
// { error }; the shapes line up at run time.
const as = (a: unknown) => a as FormAction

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
      className={`scroll-mt-24 font-body ${KIT_BOX} ${KIT_WORDS}`}
      data-testid="case-flash"
    >
      {message}
    </p>
  )
}

function WhoPays() {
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

export function DecideCaseForm({ caseId, leftCents, cancel, item }: DecideProps) {
  const [decision, setDecision] = useState<'refund' | 'no_refund'>('refund')
  const amountId = useId()
  const noteId = useId()
  const refund = decision === 'refund'
  return (
    <ShopForm
      action={as(decideAndAnnounce)}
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
              <WhoPays />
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

interface RefundProps {
  partId: string
  leftCents: number
  requestKey: string
  item: string
}

export function AdminRefundForm({ partId, leftCents, requestKey, item }: RefundProps) {
  const amountId = useId()
  const reasonId = useId()
  return (
    <ShopForm
      action={as(adminRefundAction)}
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
          <WhoPays />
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

export function ResetDownloadsForm({ grantId, item }: { grantId: string; item: string }) {
  return (
    <ShopForm
      action={as(resetDownloadsAction)}
      hidden={{ grant_id: grantId }}
      submit="Reset to 0 of 5"
      item={item}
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

export function SubmitEvidenceForm({ disputeId, draft, item }: EvidenceProps) {
  const id = useId()
  return (
    <ShopForm
      action={as(submitEvidenceAction)}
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

