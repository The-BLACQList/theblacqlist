'use client'

import { useEffect, useRef, useState, type ComponentProps } from 'react'

import {
  adminRefundAction,
  decideCaseAction,
  resetDownloadsAction,
  submitEvidenceAction,
  type AdminCaseState,
} from '@/lib/actions/admin/shopCases'
import { ActionForm, INPUT, LABEL, RefundFields } from '@/components/marketplace/orders/ProtectionForms'

// Ticket 228: the buttons on /admin/marketplace/cases. The actions check the
// admin session again and write the audit log.

type FormAction = ComponentProps<typeof ActionForm>['action']
// The admin actions return { ok: false, error } where the shared form reads
// { error }; the shapes line up at run time.
const as = (a: unknown) => a as FormAction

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
      className="scroll-mt-24 rounded-lg bg-green-50 px-4 py-3 font-body text-sm text-green-800"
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

export function DecideCaseForm({ caseId, leftCents, cancel }: { caseId: string; leftCents: number; cancel: boolean }) {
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

export function AdminRefundForm({
  partId,
  leftCents,
  requestKey,
}: {
  partId: string
  leftCents: number
  requestKey: string
}) {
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

export function ResetDownloadsForm({ grantId }: { grantId: string }) {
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

export function SubmitEvidenceForm({ disputeId, draft }: { disputeId: string; draft: string }) {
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
        <textarea name="summary" required maxLength={10000} rows={6} defaultValue={draft} className={`${INPUT} mt-1`} />
      </label>
    </ActionForm>
  )
}
