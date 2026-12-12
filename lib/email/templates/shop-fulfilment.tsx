import { Section, Text } from '@react-email/components'

import { Box, P, ShopSellerLayout } from './shop-seller'

// Ticket 227. The emails shipping sends: the shopper's shipped note, the delay
// notice (Mail Order Rule; wording from shipping-and-delivery-policy.md §5),
// the canceled-and-refunded note, the seller's reminder and late note, and the
// admin alert when a payout keeps failing. Previews on /admin/email-preview.

const SITE = 'https://theblacqlist.com'

const money = (cents: number) => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })

export type CancelReason = 'auto_late' | 'buyer_delay' | 'admin' | 'buyer_request'

// ─── Shopper ─────────────────────────────────────────────────────────────────

export const orderShippedSubject = (shopName: string) => `Your Order From ${shopName} Has Shipped`

export function OrderShippedEmail({
  shopName,
  publicRef,
  carrier,
  trackingNumber,
  trackingUrl,
  orderUrl,
}: {
  shopName: string
  publicRef: string
  /** "USPS" */
  carrier: string
  trackingNumber: string
  /** The carrier's page, or null for Other. */
  trackingUrl: string | null
  orderUrl: string
}) {
  return (
    <ShopSellerLayout
      preview={`${shopName} shipped your part of order ${publicRef}.`}
      eyebrow="Shipped"
      heading={`${shopName} shipped your order.`}
      buttonLabel={trackingUrl ? 'Track Your Package' : 'View Your Order'}
      buttonUrl={trackingUrl ?? orderUrl}
    >
      <P>Your part of order {publicRef} from {shopName} is on its way.</P>
      <Box label="Tracking">
        {carrier}: {trackingNumber}
      </Box>
      <P>When it arrives, you can mark it delivered on your order page.</P>
    </ShopSellerLayout>
  )
}

/** shipping-and-delivery-policy.md §5. */
export const delayNoticeSubject = (shopName: string) => `Your Order From ${shopName} Is Running Late`

export function DelayNoticeEmail({
  shopName,
  revisedDate,
  autoCancelDate,
  orderUrl,
}: {
  shopName: string
  /** "Tuesday, December 16", or null when the shop gave no new date. */
  revisedDate: string | null
  autoCancelDate: string
  orderUrl: string
}) {
  return (
    <ShopSellerLayout
      preview={`${shopName} hasn't shipped your order yet.`}
      eyebrow="Running Late"
      heading={`Your order from ${shopName} is running late.`}
      buttonLabel="Cancel for a Full Refund"
      buttonUrl={orderUrl}
    >
      <P>
        {shopName} hasn&apos;t shipped your order yet.{' '}
        {revisedDate ? `They now expect to ship it by ${revisedDate}.` : "They haven't given us a new ship date."} You can
        wait, or cancel this part of your order for a full refund. If it hasn&apos;t shipped by {autoCancelDate},
        we&apos;ll cancel it and refund you.
      </P>
    </ShopSellerLayout>
  )
}

export const partCanceledSubject = (shopName: string) => `Your Order From ${shopName} Was Canceled and Refunded`

const shopperReason: Record<CancelReason, string> = {
  auto_late: "It hadn't shipped within 7 days of the ship-by date, so we canceled it.",
  buyer_delay: 'You canceled it after the shop ran late.',
  admin: 'Our team canceled it.',
  buyer_request: 'The shop agreed to your request to cancel.',
}

export function PartCanceledEmail({
  shopName,
  publicRef,
  reason,
  refundCents,
  orderUrl,
}: {
  shopName: string
  publicRef: string
  reason: CancelReason
  refundCents: number
  orderUrl: string
}) {
  return (
    <ShopSellerLayout
      preview={`We refunded ${money(refundCents)} for your part of order ${publicRef} from ${shopName}.`}
      eyebrow="Refunded"
      heading={`We refunded your order from ${shopName}.`}
      buttonLabel="View Your Order"
      buttonUrl={orderUrl}
    >
      <P>
        Your part of order {publicRef} from {shopName} is canceled. {shopperReason[reason]}
      </P>
      <Box label="Refund">{money(refundCents)} to the card you paid with, including shipping and tax</Box>
      <P>Refunds usually show on your statement in 5 to 10 business days. The rest of your order is not affected.</P>
    </ShopSellerLayout>
  )
}

// ─── Seller ──────────────────────────────────────────────────────────────────

const ordersUrl = (siteUrl: string) => `${siteUrl}/dashboard/orders`

export const shipReminderSubject = (publicRef: string, shipBy: string) => `Ship Order ${publicRef} by ${shipBy}`

export function ShipReminderEmail({
  shopName,
  publicRef,
  shipBy,
  siteUrl = SITE,
}: {
  shopName: string
  publicRef: string
  /** "Tuesday, December 16" */
  shipBy: string
  siteUrl?: string
}) {
  return (
    <ShopSellerLayout
      preview={`Order ${publicRef} needs to ship by ${shipBy}.`}
      eyebrow="Ship Soon"
      heading={`Order ${publicRef} ships by ${shipBy}.`}
      buttonLabel="Open Your Orders"
      buttonUrl={ordersUrl(siteUrl)}
    >
      <P>
        {shopName}, a shopper is waiting on order {publicRef}. Ship it by {shipBy} and add the tracking number when you
        mark it shipped. Your payout starts when it ships.
      </P>
      <P>
        Running behind? Set a new ship date, up to 7 days later, before {shipBy}. We&apos;ll tell the shopper, and they
        can wait or cancel for a full refund.
      </P>
    </ShopSellerLayout>
  )
}

export const sellerLateSubject = (publicRef: string) => `Order ${publicRef} Is Late`

export function SellerLateEmail({
  shopName,
  publicRef,
  shipBy,
  autoCancelDate,
  siteUrl = SITE,
}: {
  shopName: string
  publicRef: string
  shipBy: string
  autoCancelDate: string
  siteUrl?: string
}) {
  return (
    <ShopSellerLayout
      preview={`Order ${publicRef} didn't ship by ${shipBy}. We told the shopper.`}
      eyebrow="Late Order"
      heading={`Order ${publicRef} is late.`}
      buttonLabel="Open Your Orders"
      buttonUrl={ordersUrl(siteUrl)}
    >
      <P>
        {shopName}, order {publicRef} was due to ship by {shipBy}. We tell shoppers when an order is late, so we sent
        them a delay notice. They can cancel for a full refund at any time until it ships.
      </P>
      <Box label="Ship It By">
        {autoCancelDate}. If it hasn&apos;t shipped by then, we cancel it and refund the shopper.
      </Box>
    </ShopSellerLayout>
  )
}

export const sellerPartCanceledSubject = (publicRef: string) => `Order ${publicRef} Was Canceled`

const sellerReason: Record<CancelReason, string> = {
  auto_late: "It hadn't shipped within 7 days of the ship-by date.",
  buyer_delay: 'The shopper canceled it after the delay notice.',
  admin: 'Our team canceled it.',
  buyer_request: "You agreed to the shopper's request to cancel.",
}

export function SellerPartCanceledEmail({
  shopName,
  publicRef,
  reason,
  owedCents,
  siteUrl = SITE,
}: {
  shopName: string
  publicRef: string
  reason: CancelReason
  /** The fee and card processing kept on a refund (fees-and-payouts §7). */
  owedCents: number
  siteUrl?: string
}) {
  return (
    <ShopSellerLayout
      preview={`Order ${publicRef} was canceled and the shopper refunded.`}
      eyebrow="Order Canceled"
      heading={`Order ${publicRef} was canceled.`}
      buttonLabel="Open Your Orders"
      buttonUrl={ordersUrl(siteUrl)}
    >
      <P>
        {shopName}, we canceled order {publicRef} and refunded the shopper. {sellerReason[reason]} Please don&apos;t ship
        it. The items are back in your stock, and there is no payout for this order.
      </P>
      {owedCents > 0 && (
        <P>
          The BLACQList fee and card processing on this order ({money(owedCents)}) are not refunded on cancellations, as
          set out in the Fees and Payouts terms. We take it from a future payout.
        </P>
      )}
    </ShopSellerLayout>
  )
}

// ─── Admin ───────────────────────────────────────────────────────────────────

export const transferFailedSubject = (publicRef: string) => `Payout for Order ${publicRef} Keeps Failing`

export function TransferFailedEmail({
  publicRef,
  shopName,
  amountCents,
  attempts,
  error,
  sellerOrderId,
  siteUrl = SITE,
}: {
  publicRef: string
  shopName: string
  amountCents: number
  attempts: number
  error: string
  sellerOrderId: string
  siteUrl?: string
}) {
  return (
    <ShopSellerLayout
      preview={`${money(amountCents)} to ${shopName} failed ${attempts} times.`}
      eyebrow="Admin Alert"
      heading={`A payout to ${shopName} keeps failing.`}
      buttonLabel="Open Shop Orders"
      buttonUrl={`${siteUrl}/admin/marketplace/orders?q=${encodeURIComponent(publicRef)}`}
    >
      <P>
        We tried to pay {shopName} {money(amountCents)} for order {publicRef} {attempts} times. We keep trying, further
        apart each time.
      </P>
      <Section style={shopBox}>
        <Text style={row}>Last Error: {error}</Text>
        <Text style={row}>Part Id: {sellerOrderId}</Text>
      </Section>
    </ShopSellerLayout>
  )
}

const shopBox: React.CSSProperties = {
  border: '1px solid #ECEAE6',
  borderRadius: '6px',
  margin: '0 0 16px',
  padding: '12px 16px',
}
const row: React.CSSProperties = { color: '#595758', fontSize: '14px', lineHeight: '1.5', margin: '0 0 2px' }
