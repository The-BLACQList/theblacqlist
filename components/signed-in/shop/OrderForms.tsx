'use client'

import { useState } from 'react'

import { FOCUS_RING } from '@/components/account/refresh/look'
import {
  Field,
  PhotosField,
  ShopForm,
  fieldClass,
  type FieldErrors,
} from '@/components/signed-in/shop/ShopForm'
import {
  answerCaseAction,
  disputeNoteAction,
  refundCaseAction,
  sellerRefundAction,
} from '@/lib/actions/marketplace/buyerProtection'
import { markShippedAction, setRevisedShipByAction } from '@/lib/actions/marketplace/shopOrders'
import { CARRIERS, normalizeTracking } from '@/lib/marketplace/fulfilment'
import { formatCartCents } from '@/lib/marketplace/cart/build'
import { trackingProblem } from '@/components/signed-in/shop/orderWords'

/**
 * Ticket 430: what a seller does with an order, in the new look. The same
 * actions and field names as PartForms.tsx and ProtectionForms.tsx, which stay
 * for the shopper's order page, admin and the flag off.
 */

const text = (fd: FormData, name: string) => String(fd.get(name) ?? '').trim()

export function MarkShipped({ partId, item }: { partId: string; item?: string }) {
  const carrierId = `carrier-${partId}`
  const trackingId = `tracking-${partId}`
  return (
    <ShopForm
      action={markShippedAction}
      hidden={{ seller_order_id: partId }}
      submit="Mark Shipped"
      item={item}
      pendingLabel="Marking Shipped"
      done="shipped"
      note="Choosing Mark Shipped emails the shopper your carrier and tracking number."
      testId="mark-shipped-form"
      check={(fd) => {
        const wrong: FieldErrors = {}
        const carrier = text(fd, 'carrier')
        if (!carrier) wrong[carrierId] = 'Choose a carrier.'
        if (!normalizeTracking(text(fd, 'tracking'))) wrong[trackingId] = trackingProblem(carrier)
        return wrong
      }}
    >
      {(errors) => (
        // Side by side by the card's own width: at laptop size the card is narrow.
        <div className="@container">
          <div className="grid items-start gap-4 @lg:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
            <Field
              id={carrierId}
              label="Carrier"
              hint="Who is delivering it."
              error={errors[carrierId]}
            >
              {(p) => (
                <select
                  {...p}
                  name="carrier"
                  required
                  defaultValue=""
                  className={fieldClass(!!errors[carrierId])}
                >
                  <option value="">Choose a Carrier</option>
                  {CARRIERS.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field
              id={trackingId}
              label="Tracking Number"
              hint="From the label your carrier printed."
              error={errors[trackingId]}
            >
              {(p) => (
                <input
                  {...p}
                  name="tracking"
                  required
                  maxLength={60}
                  autoComplete="off"
                  spellCheck={false}
                  className={`${fieldClass(!!errors[trackingId])} uppercase`}
                />
              )}
            </Field>
          </div>
        </div>
      )}
    </ShopForm>
  )
}

export function NewShipDate({
  partId,
  min,
  max,
  item,
}: {
  partId: string
  min: string
  max: string
  item?: string
}) {
  const id = `ship-by-${partId}`
  return (
    <ShopForm
      action={setRevisedShipByAction}
      hidden={{ seller_order_id: partId }}
      submit="Set a New Ship Date"
      item={item}
      pendingLabel="Saving Date"
      done="date"
      quiet
      confirm="We'll email the shopper that this order is late, and they can cancel for a full refund. You can set a new date once."
      testId="revised-ship-by-form"
      check={(fd): FieldErrors => {
        const day = text(fd, 'revised_ship_by')
        return day >= min && day <= max
          ? {}
          : { [id]: 'Choose a day in the 7 days after your ship date.' }
      }}
    >
      {(errors) => (
        <Field
          id={id}
          label="New Ship Date"
          hint="Up to 7 days later. We email the shopper, and they can cancel for a full refund."
          error={errors[id]}
        >
          {(p) => (
            <input
              {...p}
              type="date"
              name="revised_ship_by"
              required
              min={min}
              max={max}
              className={`${fieldClass(!!errors[id])} md:max-w-56`}
            />
          )}
        </Field>
      )}
    </ShopForm>
  )
}

/** A choice whose whole row is the target (rule 28's size, for radios). */
export function Choice({
  name,
  value,
  checked,
  onChoose,
  children,
}: {
  name: string
  value: string
  checked: boolean
  onChoose: () => void
  children: React.ReactNode
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 font-body text-base text-ink">
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={onChoose}
        className={`size-5 shrink-0 accent-ink ${FOCUS_RING}`}
      />
      <span className="min-w-0">{children}</span>
    </label>
  )
}

export function HowMuch({
  id,
  leftCents,
  error,
}: {
  id: string
  leftCents: number
  error?: string
}) {
  const [scope, setScope] = useState<'full' | 'amount'>('full')
  return (
    <fieldset className="m-0 grid min-w-0 gap-1 border-0 p-0">
      <legend className="p-0 font-subhead text-base font-semibold text-ink">How Much</legend>
      <Choice
        name="scope"
        value="full"
        checked={scope === 'full'}
        onChoose={() => setScope('full')}
      >
        Everything Left · {formatCartCents(leftCents)} With Tax
      </Choice>
      <Choice
        name="scope"
        value="amount"
        checked={scope === 'amount'}
        onChoose={() => setScope('amount')}
      >
        Part of It
      </Choice>
      {scope === 'amount' && (
        <div className="mt-2">
          <Field
            id={id}
            label="Amount"
            hint="In dollars before tax, like 12.50. We add the matching tax."
            error={error}
          >
            {(p) => (
              <input
                {...p}
                name="amount"
                inputMode="decimal"
                autoComplete="off"
                required
                className={`${fieldClass(!!error)} md:max-w-40`}
              />
            )}
          </Field>
        </div>
      )}
    </fieldset>
  )
}

export const amountCheck =
  (id: string) =>
  (fd: FormData): FieldErrors =>
    text(fd, 'scope') === 'amount' && !(Number(text(fd, 'amount').replace(/[$,]/g, '')) > 0)
      ? { [id]: 'Enter the amount to refund, like 12.50.' }
      : {}

export function RefundOrder({
  partId,
  leftCents,
  requestKey,
  item,
}: {
  partId: string
  leftCents: number
  requestKey: string
  item?: string
}) {
  const id = `refund-${partId}`
  return (
    <ShopForm
      action={sellerRefundAction}
      hidden={{ seller_order_id: partId, request_key: requestKey }}
      submit="Refund"
      item={item}
      pendingLabel="Refunding"
      quiet
      confirm="Refund the shopper? This can't be undone."
      testId="seller-refund-form"
      check={amountCheck(id)}
    >
      {(errors) => <HowMuch id={id} leftCents={leftCents} error={errors[id]} />}
    </ShopForm>
  )
}

export function RefundCase({
  caseId,
  leftCents,
  cancel,
  item,
}: {
  caseId: string
  leftCents: number
  cancel: boolean
  item: string
}) {
  const id = `refund-case-${caseId}`
  return (
    <ShopForm
      action={refundCaseAction}
      hidden={{ case_id: caseId }}
      submit={cancel ? 'Cancel and Refund' : 'Refund the Shopper'}
      item={item}
      pendingLabel="Refunding"
      quiet
      confirm="Refund the shopper? This can't be undone."
      testId="refund-case-form"
      check={cancel ? undefined : amountCheck(id)}
    >
      {cancel
        ? undefined
        : (errors) => <HowMuch id={id} leftCents={leftCents} error={errors[id]} />}
    </ShopForm>
  )
}

export function AnswerCase({ caseId, item }: { caseId: string; item: string }) {
  const id = `answer-${caseId}`
  return (
    <ShopForm
      action={answerCaseAction}
      hidden={{ case_id: caseId }}
      submit="Send Answer"
      item={item}
      pendingLabel="Sending"
      testId="answer-case-form"
      check={(fd): FieldErrors => (text(fd, 'note') ? {} : { [id]: 'Write your answer first.' })}
    >
      {(errors) => (
        <Field
          id={id}
          label="Your Answer to the Shopper"
          hint="Say what you can do and by when."
          error={errors[id]}
        >
          {(p) => (
            <textarea
              {...p}
              name="note"
              required
              maxLength={2000}
              rows={3}
              className={fieldClass(!!errors[id], true)}
            />
          )}
        </Field>
      )}
    </ShopForm>
  )
}

export function DisputeNote({
  disputeId,
  listingId,
  note,
  item,
}: {
  disputeId: string
  listingId: string
  note: string | null
  item: string
}) {
  const id = `dispute-${disputeId}`
  return (
    <ShopForm
      action={disputeNoteAction}
      hidden={{ dispute_id: disputeId, listing_id: listingId }}
      submit={note ? 'Update Your Note' : 'Save Your Note'}
      item={item}
      pendingLabel="Saving"
      testId="dispute-note-form"
      photos
      check={(fd): FieldErrors => (text(fd, 'note') ? {} : { [id]: 'Write your note first.' })}
    >
      {(errors) => (
        <>
          <Field
            id={id}
            label="Your Note for the Bank"
            hint="Tracking, messages with the shopper and what was sent."
            error={errors[id]}
          >
            {(p) => (
              <textarea
                {...p}
                name="note"
                required
                maxLength={2000}
                rows={4}
                defaultValue={note ?? ''}
                className={fieldClass(!!errors[id], true)}
              />
            )}
          </Field>
          <PhotosField id={`${id}-photos`} />
        </>
      )}
    </ShopForm>
  )
}
