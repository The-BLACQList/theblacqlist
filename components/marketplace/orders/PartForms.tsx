'use client'

import { useActionState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, Mail } from 'lucide-react'

import {
  cancelForRefundAction,
  markDeliveredAction,
  markShippedAction,
  setRevisedShipByAction,
  type ShopOrderState,
} from '@/lib/actions/marketplace/shopOrders'
import { CARRIERS } from '@/lib/marketplace/fulfilment'
import { ORDER_DONE_PARAM, type OrderDone } from '@/lib/marketplace/orders/done'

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
  pendingLabel,
  done,
  quiet,
  confirm,
  note,
  children,
  testId,
  guestToken,
}: {
  action: Action
  partId: string
  /** A guest order's link token (guestLink.ts). */
  guestToken?: string
  submit: string
  /** The button's words while the action runs, e.g. "Marking Shipped". */
  pendingLabel: string
  /** Which notice the order page shows once this worked (DoneNotice.tsx). */
  done: OrderDone
  quiet?: boolean
  /** Asked before sending, for the buttons that can't be undone. */
  confirm?: string
  /** A line right above the button, e.g. that the shopper gets an email (piece 4). */
  note?: ReactNode
  children?: ReactNode
  testId: string
}) {
  const router = useRouter()
  // Once it worked the order moves on and this form is gone from the refreshed
  // page, so the page's DoneNotice carries the message instead (piece 4). The
  // URL change runs here, not in an effect, because the revalidated page can
  // unmount this form in the same commit as the result.
  const run = async (prev: unknown, fd: FormData): Promise<ShopOrderState> => {
    const res = await action(prev, fd)
    if (res && 'ok' in res) {
      const url = new URL(window.location.href)
      url.searchParams.set(ORDER_DONE_PARAM, done)
      router.replace(`${url.pathname}${url.search}`, { scroll: false })
    }
    return res
  }
  const [state, dispatch, pending] = useActionState(run, null)
  const worked = !!state && 'ok' in state

  return (
    <form
      action={dispatch}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault()
      }}
      className="space-y-3"
      aria-busy={pending}
      data-testid={testId}
      data-pending={pending ? 'true' : undefined}
    >
      <input type="hidden" name="seller_order_id" value={partId} />
      {guestToken && <input type="hidden" name="guest_token" value={guestToken} />}
      {children && (
        <fieldset disabled={pending || worked} className="min-w-0 border-0 p-0 disabled:opacity-60">
          {children}
        </fieldset>
      )}
      {note && (
        <p
          id={`${testId}-note`}
          className="flex items-start gap-2 rounded-lg border border-amber-gold/40 bg-amber-gold/10 px-3 py-2 font-body text-sm text-brand-black"
          data-testid={`${testId}-note`}
        >
          <Mail className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{note}</span>
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending || worked}
          className={quiet ? QUIET : BUTTON}
          aria-describedby={note ? `${testId}-note` : undefined}
          data-testid={`${testId}-submit`}
        >
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          {pending ? pendingLabel : submit}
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
    <PartForm action={markShippedAction} partId={partId} submit="Mark Shipped"
      pendingLabel="Marking Shipped"
      done="shipped"
      note="Clicking Mark Shipped emails the shopper your carrier and tracking number."
      testId="mark-shipped-form"
    >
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
      pendingLabel="Saving Date"
      done="date"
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
      pendingLabel="Canceling"
      done="canceled"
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
      pendingLabel="Marking Delivered"
      done="delivered"
      quiet
      testId="mark-delivered-form"
    />
  )
}
