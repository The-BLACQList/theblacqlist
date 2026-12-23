'use client'

import { useId } from 'react'

import { Field, ShopForm, fieldClass } from '@/components/signed-in/shop/ShopForm'
import {
  adminCancelPartAction,
  orderHoldAction,
  sellerFreezeAction,
  type AdminOrderState,
} from '@/lib/actions/admin/shopOrders'

// Ticket 227: the buttons on /admin/marketplace/orders. Each asks for a short
// reason; the form says it goes in the audit log.

type Action = (prev: AdminOrderState, fd: FormData) => Promise<AdminOrderState>

interface ReasonFormProps {
  action: Action
  hidden: Record<string, string>
  submit: string
  confirm?: string
  /** The order or seller, read after the button's words. */
  item: string
  danger?: boolean
  testId: string
}

function ReasonForm({ action, hidden, submit, confirm, item, danger, testId }: ReasonFormProps) {
  const id = useId()
  return (
    <ShopForm
      action={action}
      hidden={hidden}
      submit={submit}
      item={item}
      confirm={confirm}
      quiet={!danger}
      danger={danger}
      again={!danger}
      check={(fd) =>
        String(fd.get('reason') ?? '').trim() ? {} : { [id]: 'Say why, in a few words.' }
      }
      testId={testId}
    >
      {(errors) => (
        <Field
          id={id}
          label={`Reason to ${submit}`}
          hint="Saved in the audit log."
          error={errors[id]}
        >
          {(p) => (
            // Holding flips to releasing: a new button gets an empty reason.
            <input
              {...p}
              key={submit}
              name="reason"
              required
              maxLength={300}
              autoComplete="off"
              className={`${fieldClass(!!errors[id])} md:max-w-md`}
            />
          )}
        </Field>
      )}
    </ShopForm>
  )
}

export function OrderHoldForm({
  orderId,
  held,
  item,
}: {
  orderId: string
  held: boolean
  item: string
}) {
  return (
    <ReasonForm
      action={orderHoldAction}
      hidden={{ order_id: orderId, hold: held ? 'false' : 'true' }}
      submit={held ? 'Release Payouts' : 'Hold Payouts'}
      item={item}
      testId="order-hold-form"
    />
  )
}

export function SellerFreezeForm({
  listingId,
  frozen,
  item,
}: {
  listingId: string
  frozen: boolean
  item: string
}) {
  return (
    <ReasonForm
      action={sellerFreezeAction}
      hidden={{ listing_id: listingId, freeze: frozen ? 'false' : 'true' }}
      submit={frozen ? 'Unfreeze Seller' : 'Freeze Seller'}
      confirm={
        frozen ? undefined : 'Freeze payouts on this seller’s orders until you unfreeze them?'
      }
      item={item}
      testId="seller-freeze-form"
    />
  )
}

export function AdminCancelPartForm({ partId, item }: { partId: string; item: string }) {
  return (
    <ReasonForm
      action={adminCancelPartAction}
      hidden={{ seller_order_id: partId }}
      submit="Cancel and Refund"
      confirm="Cancel this part and refund the shopper its items, shipping and tax? This can't be undone."
      item={item}
      danger
      testId="admin-cancel-part-form"
    />
  )
}
