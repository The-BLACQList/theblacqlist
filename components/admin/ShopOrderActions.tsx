'use client'

import { useActionState, type ReactNode } from 'react'
import { Loader2 } from 'lucide-react'

import {
  adminCancelPartAction,
  orderHoldAction,
  sellerFreezeAction,
  type AdminOrderState,
} from '@/lib/actions/admin/shopOrders'

// Ticket 227: the buttons on /admin/marketplace/orders. Each asks for a short
// reason, which goes in the audit log.

type Action = (prev: AdminOrderState, fd: FormData) => Promise<AdminOrderState>

const BUTTON =
  'inline-flex min-h-[36px] items-center gap-2 rounded-full border border-charcoal/20 bg-white px-4 font-subhead text-xs font-semibold text-brand-black hover:border-amber-gold disabled:opacity-50'
const INPUT =
  'h-9 w-full min-w-[12rem] rounded-lg border border-charcoal/20 bg-white px-3 font-body text-xs text-brand-black focus:border-amber-gold focus:outline-none'

function ReasonForm({
  action,
  hidden,
  submit,
  confirm,
  testId,
}: {
  action: Action
  hidden: Record<string, string>
  submit: string
  confirm?: string
  testId: string
}): ReactNode {
  const [state, dispatch, pending] = useActionState(action, null)
  return (
    <form
      action={dispatch}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault()
      }}
      className="flex flex-wrap items-center gap-2"
      data-testid={testId}
    >
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <input name="reason" required maxLength={300} placeholder="Reason" aria-label="Reason" className={INPUT} />
      <button type="submit" disabled={pending} className={BUTTON}>
        {pending && <Loader2 className="size-3 animate-spin" aria-hidden="true" />}
        {submit}
      </button>
      {state && !state.ok && (
        <p role="alert" className="font-body text-xs text-red-700">
          {state.error}
        </p>
      )}
      {state?.ok && (
        <p role="status" className="font-body text-xs text-charcoal">
          {state.message}
        </p>
      )}
    </form>
  )
}

export function OrderHoldForm({ orderId, held }: { orderId: string; held: boolean }) {
  return (
    <ReasonForm
      action={orderHoldAction}
      hidden={{ order_id: orderId, hold: held ? 'false' : 'true' }}
      submit={held ? 'Release Payouts' : 'Hold Payouts'}
      testId="order-hold-form"
    />
  )
}

export function SellerFreezeForm({ listingId, frozen }: { listingId: string; frozen: boolean }) {
  return (
    <ReasonForm
      action={sellerFreezeAction}
      hidden={{ listing_id: listingId, freeze: frozen ? 'false' : 'true' }}
      submit={frozen ? 'Unfreeze Seller' : 'Freeze Seller'}
      confirm={frozen ? undefined : 'Freeze payouts on this seller’s orders until you unfreeze them?'}
      testId="seller-freeze-form"
    />
  )
}

export function AdminCancelPartForm({ partId }: { partId: string }) {
  return (
    <ReasonForm
      action={adminCancelPartAction}
      hidden={{ seller_order_id: partId }}
      submit="Cancel and Refund"
      confirm="Cancel this part and refund the shopper its items, shipping and tax? This can't be undone."
      testId="admin-cancel-part-form"
    />
  )
}
