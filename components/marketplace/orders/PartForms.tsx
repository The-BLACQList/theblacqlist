'use client'

import { useActionState, type ReactNode } from 'react'
import { Loader2 } from 'lucide-react'

import {
  cancelForRefundAction,
  markDeliveredAction,
  markShippedAction,
  setRevisedShipByAction,
  type ShopOrderState,
} from '@/lib/actions/marketplace/shopOrders'
import { CARRIERS } from '@/lib/marketplace/fulfilment'

// Ticket 227: the forms on one part of an order. Seller: Mark Shipped and Set
// a New Ship Date (/dashboard/orders). Shopper: Cancel for a Full Refund and
// Mark Delivered (/orders/[ref]). Each action checks who is asking again.

type Action = (prev: unknown, fd: FormData) => Promise<ShopOrderState>

const BUTTON =
  'inline-flex min-h-[44px] items-center gap-2 rounded-full bg-amber-gold px-5 font-subhead text-sm font-bold text-brand-black hover:bg-light-gold disabled:opacity-50'
const QUIET =
  'inline-flex min-h-[44px] items-center gap-2 rounded-full border border-charcoal/20 bg-white px-5 font-subhead text-sm font-semibold text-brand-black hover:border-amber-gold disabled:opacity-50'
const INPUT =
  'h-11 w-full rounded-lg border border-charcoal/20 bg-white px-3 font-body text-sm text-brand-black focus:border-amber-gold focus:outline-none'
const LABEL = 'block font-subhead text-xs font-semibold text-charcoal'

function PartForm({
  action,
  partId,
  submit,
  quiet,
  confirm,
  children,
  testId,
  guestToken,
}: {
  action: Action
  partId: string
  /** A guest order's link token (guestLink.ts). */
  guestToken?: string
  submit: string
  quiet?: boolean
  /** Asked before sending, for the buttons that can't be undone. */
  confirm?: string
  children?: ReactNode
  testId: string
}) {
  const [state, dispatch, pending] = useActionState(action, null)
  return (
    <form
      action={dispatch}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault()
      }}
      className="space-y-3"
      data-testid={testId}
    >
      <input type="hidden" name="seller_order_id" value={partId} />
      {guestToken && <input type="hidden" name="guest_token" value={guestToken} />}
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending || (!!state && 'ok' in state)} className={quiet ? QUIET : BUTTON}>
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          {submit}
        </button>
        {state && 'error' in state && (
          <p role="alert" className="font-body text-sm text-red-700">
            {state.error}
          </p>
        )}
        {state && 'ok' in state && (
          <p role="status" className="font-body text-sm text-charcoal">
            {state.message}
          </p>
        )}
      </div>
    </form>
  )
}

export function MarkShippedForm({ partId }: { partId: string }) {
  return (
    <PartForm action={markShippedAction} partId={partId} submit="Mark Shipped" testId="mark-shipped-form">
      <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
        <label className={LABEL}>
          Carrier
          <select name="carrier" required defaultValue="usps" className={`${INPUT} mt-1`}>
            {CARRIERS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <label className={LABEL}>
          Tracking Number
          <input
            name="tracking"
            required
            minLength={8}
            maxLength={60}
            autoComplete="off"
            spellCheck={false}
            className={`${INPUT} mt-1 uppercase`}
          />
        </label>
      </div>
    </PartForm>
  )
}

export function RevisedShipByForm({ partId, min, max }: { partId: string; min: string; max: string }) {
  return (
    <PartForm
      action={setRevisedShipByAction}
      partId={partId}
      submit="Set a New Ship Date"
      quiet
      confirm="We'll email the shopper that this order is late, and they can cancel for a full refund. You can set a new date once."
      testId="revised-ship-by-form"
    >
      <label className={LABEL}>
        New Ship-By Date (Up to 7 Days Later)
        <input type="date" name="revised_ship_by" required min={min} max={max} className={`${INPUT} mt-1 sm:max-w-[14rem]`} />
      </label>
    </PartForm>
  )
}

export function CancelForRefundForm({ partId, guestToken }: { partId: string; guestToken?: string }) {
  return (
    <PartForm
      action={cancelForRefundAction}
      partId={partId}
      guestToken={guestToken}
      submit="Cancel for a Full Refund"
      confirm="Cancel this part of your order? We refund its items, shipping and tax to your card."
      testId="cancel-refund-form"
    />
  )
}

export function MarkDeliveredForm({ partId, guestToken }: { partId: string; guestToken?: string }) {
  return (
    <PartForm
      action={markDeliveredAction}
      partId={partId}
      guestToken={guestToken}
      submit="Mark Delivered"
      quiet
      testId="mark-delivered-form"
    />
  )
}
