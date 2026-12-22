import type { ReactElement } from 'react'
import { render } from '@react-email/components'

import { FOCUS_RING } from '@/components/account/refresh/look'
import { PANEL } from '@/components/admin/adminClasses'
import {
  INFORM_PAUSED_SUBJECT,
  INFORM_REQUIRED_SUBJECT,
  INFORM_YEARLY_SUBJECT,
  InformPausedEmail,
  InformRequiredEmail,
  InformYearlyEmail,
  PAYOUT_FAILED_SUBJECT,
  PAYOUTS_READY_SUBJECT,
  PayoutFailedEmail,
  PayoutsReadyEmail,
  STRIPE_NEEDS_INFO_SUBJECT,
  StripeNeedsInfoEmail,
  PROOF_HIDDEN_SUBJECT,
  PROOF_REMINDER_SUBJECT,
  PROOF_REQUESTED_SUBJECT,
  PRODUCT_APPROVED_SUBJECT,
  PRODUCT_REJECTED_SUBJECT,
  ProductApprovedEmail,
  ProductRejectedEmail,
  ProofHiddenEmail,
  ProofReminderEmail,
  ProofRequestedEmail,
  SELLER_STRIKE_SUBJECT,
  SELLER_SUSPENDED_SUBJECT,
  SellerStrikeEmail,
  SellerSuspendedEmail,
} from '@/lib/email/templates/shop-seller'
import {
  OrderHeldEmail,
  OrderAlertEmail,
  OrderPlacedEmail,
  SellerNewOrderEmail,
  newOrderSubject,
  orderHeldSubject,
  orderAlertSubject,
  caseReadySubject,
  orderPlacedSubject,
} from '@/lib/email/templates/shop-order'
import {
  DelayNoticeEmail,
  OrderShippedEmail,
  PartCanceledEmail,
  SellerLateEmail,
  SellerPartCanceledEmail,
  ShipReminderEmail,
  TransferFailedEmail,
  delayNoticeSubject,
  orderShippedSubject,
  partCanceledSubject,
  sellerLateSubject,
  sellerPartCanceledSubject,
  shipReminderSubject,
  transferFailedSubject,
} from '@/lib/email/templates/shop-fulfilment'
import {
  CaseDecidedEmail,
  CaseOpenedEmail,
  CaseReplyEmail,
  DigitalReadyEmail,
  DisputeOpenedEmail,
  DownloadLimitEmail,
  RefundedEmail,
  SellerRefundEmail,
  caseDecidedSubject,
  caseOpenedSubject,
  caseReplySubject,
  digitalReadySubject,
  disputeOpenedSubject,
  downloadLimitSubject,
  refundedSubject,
  sellerRefundSubject,
} from '@/lib/email/templates/shop-buyer-protection'

// Tickets 223 and 224: the Shop seller emails, rendered with sample words so the
// founder can read them before a real seller gets one. Nothing is sent here.

const PRODUCT = 'Shea Butter Body Cream'
const SHOP = 'Golden Hour Goods'
const REF = 'BQ-7K3M9QX2'
const ORDER_URL = `https://theblacqlist.com/orders/${REF}`

export const SHOP_SELLER_PREVIEWS: { key: string; subject: string; email: ReactElement }[] = [
  {
    key: 'approved',
    subject: PRODUCT_APPROVED_SUBJECT,
    email: <ProductApprovedEmail productName={PRODUCT} trustedNow />,
  },
  {
    key: 'rejected',
    subject: PRODUCT_REJECTED_SUBJECT,
    email: (
      <ProductRejectedEmail
        productName={PRODUCT}
        reasonPlain="The photos do not show the item you are selling."
        note="Please add a photo of the jar itself on a plain background."
        appealBy="December 25, 2026"
      />
    ),
  },
  {
    key: 'strike',
    subject: SELLER_STRIKE_SUBJECT,
    email: (
      <SellerStrikeEmail
        productName={PRODUCT}
        reasonPlain="The item shoppers received did not match the listing."
        strikes={1}
        limit={3}
        appealBy="December 25, 2026"
      />
    ),
  },
  {
    key: 'suspended',
    subject: SELLER_SUSPENDED_SUBJECT,
    email: <SellerSuspendedEmail appealBy="December 25, 2026" />,
  },
  {
    key: 'proof-requested',
    subject: PROOF_REQUESTED_SUBJECT,
    email: (
      <ProofRequestedEmail
        productName={PRODUCT}
        shopName={SHOP}
        dueBy="December 18, 2026"
        note="A shopper asked whether this is handmade."
        appealBy="December 25, 2026"
      />
    ),
  },
  {
    key: 'proof-reminder',
    subject: PROOF_REMINDER_SUBJECT,
    email: <ProofReminderEmail productName={PRODUCT} shopName={SHOP} dueBy="December 18, 2026" />,
  },
  {
    key: 'proof-hidden',
    subject: PROOF_HIDDEN_SUBJECT,
    email: <ProofHiddenEmail productName={PRODUCT} shopName={SHOP} />,
  },
  // Ticket 224: payouts and the INFORM Act.
  {
    key: 'payouts-ready',
    subject: PAYOUTS_READY_SUBJECT,
    email: <PayoutsReadyEmail shopName={SHOP} />,
  },
  {
    key: 'stripe-needs-info',
    subject: STRIPE_NEEDS_INFO_SUBJECT,
    email: <StripeNeedsInfoEmail shopName={SHOP} needs={['Your Bank Account', 'a Photo ID']} dueBy="December 18, 2026" />,
  },
  {
    key: 'payout-failed',
    subject: PAYOUT_FAILED_SUBJECT,
    email: <PayoutFailedEmail amount="$124.50" reason="The bank account number could not be found." />,
  },
  {
    key: 'inform-required',
    subject: INFORM_REQUIRED_SUBJECT,
    email: <InformRequiredEmail shopName={SHOP} dueBy="December 21, 2026" />,
  },
  {
    key: 'inform-yearly',
    subject: INFORM_YEARLY_SUBJECT,
    email: <InformYearlyEmail shopName={SHOP} dueBy="December 21, 2026" />,
  },
  {
    key: 'inform-paused',
    subject: INFORM_PAUSED_SUBJECT,
    email: <InformPausedEmail shopName={SHOP} />,
  },
  // Ticket 226: what a paid order sends.
  {
    key: 'order-placed',
    subject: orderPlacedSubject(REF),
    email: (
      <OrderPlacedEmail
        publicRef={REF}
        shops={[
          {
            name: SHOP,
            items: [
              { title: PRODUCT, variantLabel: 'Size: Large', quantity: 2, lineCents: 4800, productKind: 'physical' },
            ],
            shippingCents: 795,
            shipBy: 'Tuesday, December 16',
          },
          {
            name: 'Ink & Ivy Studio',
            items: [{ title: 'Budget Planner Printable', variantLabel: null, quantity: 1, lineCents: 1200, productKind: 'digital' }],
            shippingCents: 0,
            shipBy: null,
          },
        ]}
        itemsCents={6000}
        shippingCents={795}
        taxCents={476}
        totalCents={7271}
        orderUrl={`https://theblacqlist.com/orders/${REF}`}
      />
    ),
  },
  {
    key: 'order-new',
    subject: newOrderSubject(REF),
    email: (
      <SellerNewOrderEmail
        shopName={SHOP}
        publicRef={REF}
        items={[{ title: PRODUCT, variantLabel: 'Size: Large', quantity: 2, lineCents: 4800, productKind: 'physical' }]}
        shippingCents={795}
        shipTo={{ name: 'Jasmine R.', lines: ['100 Sample St', 'Atlanta, GA 30303'] }}
        shipBy="Tuesday, December 16"
      />
    ),
  },
  {
    key: 'order-held',
    subject: orderHeldSubject(REF),
    email: <OrderHeldEmail publicRef={REF} reason="subtotal 7200 vs order 7271" orderId="00000000-0000-4000-8000-000000000226" />,
  },
  // Ticket 228: admin alerts that are not a held order.
  {
    key: 'order-alert',
    subject: orderAlertSubject(REF),
    email: (
      <OrderAlertEmail
        kind="general"
        publicRef={REF}
        reason="Refunded a part that shipped at the same time."
        orderId="00000000-0000-4000-8000-000000000228"
      />
    ),
  },
  {
    key: 'case-ready',
    subject: caseReadySubject(REF),
    email: (
      <OrderAlertEmail
        kind="case"
        publicRef={REF}
        reason="The shop did not answer a not received request in time."
        orderId="00000000-0000-4000-8000-000000000228"
      />
    ),
  },
  // Ticket 227: shipping, the ship-by clock, cancels and payouts.
  {
    key: 'ship-reminder',
    subject: shipReminderSubject(REF, 'Tuesday, December 16'),
    email: <ShipReminderEmail shopName={SHOP} publicRef={REF} shipBy="Tuesday, December 16" />,
  },
  {
    key: 'order-shipped',
    subject: orderShippedSubject(SHOP),
    email: (
      <OrderShippedEmail
        shopName={SHOP}
        publicRef={REF}
        carrier="USPS"
        trackingNumber="9400111899223197428490"
        trackingUrl="https://tools.usps.com/go/TrackConfirmAction?tLabels=9400111899223197428490"
        orderUrl={ORDER_URL}
      />
    ),
  },
  {
    key: 'delay-notice',
    subject: delayNoticeSubject(SHOP),
    email: (
      <DelayNoticeEmail shopName={SHOP} revisedDate="Friday, December 19" autoCancelDate="Tuesday, December 23" orderUrl={ORDER_URL} />
    ),
  },
  {
    key: 'seller-late',
    subject: sellerLateSubject(REF),
    email: <SellerLateEmail shopName={SHOP} publicRef={REF} shipBy="Tuesday, December 16" autoCancelDate="Tuesday, December 23" />,
  },
  {
    key: 'part-canceled',
    subject: partCanceledSubject(SHOP),
    email: <PartCanceledEmail shopName={SHOP} publicRef={REF} reason="buyer_delay" refundCents={5974} orderUrl={ORDER_URL} />,
  },
  {
    key: 'seller-part-canceled',
    subject: sellerPartCanceledSubject(REF),
    email: <SellerPartCanceledEmail shopName={SHOP} publicRef={REF} reason="auto_late" owedCents={634} />,
  },
  {
    key: 'transfer-failed',
    subject: transferFailedSubject(REF),
    email: (
      <TransferFailedEmail
        publicRef={REF}
        shopName={SHOP}
        amountCents={4961}
        attempts={3}
        error="The destination account can't receive transfers yet."
        sellerOrderId="00000000-0000-4000-8000-000000000227"
      />
    ),
  },
  // Ticket 228: downloads, refunds, requests for help, card disputes.
  {
    key: 'digital-ready',
    subject: digitalReadySubject(REF),
    email: <DigitalReadyEmail publicRef={REF} files={['Natural Hair Care Guide (PDF)']} maxDownloads={5} orderUrl={ORDER_URL} />,
  },
  {
    key: 'download-limit',
    subject: downloadLimitSubject(REF),
    email: <DownloadLimitEmail publicRef={REF} item="Natural Hair Care Guide (PDF)" orderUrl={ORDER_URL} />,
  },
  {
    key: 'refunded',
    subject: refundedSubject(SHOP),
    email: <RefundedEmail shopName={SHOP} publicRef={REF} amountCents={1834} full={false} orderUrl={ORDER_URL} />,
  },
  {
    key: 'seller-refund',
    subject: sellerRefundSubject(REF),
    email: <SellerRefundEmail shopName={SHOP} publicRef={REF} amountCents={1834} owedCents={1700} />,
  },
  {
    key: 'case-opened',
    subject: caseOpenedSubject(REF),
    email: (
      <CaseOpenedEmail
        shopName={SHOP}
        publicRef={REF}
        kind="not_as_described"
        buyerNote="The jar arrived cracked and the cream had leaked into the box."
        respondBy="Tuesday, December 16"
      />
    ),
  },
  {
    key: 'case-reply',
    subject: caseReplySubject(REF),
    email: (
      <CaseReplyEmail
        shopName={SHOP}
        publicRef={REF}
        sellerNote="So sorry about that. We can send a new jar this week, or refund you. Which would you like?"
        orderUrl={ORDER_URL}
      />
    ),
  },
  {
    key: 'case-decided',
    subject: caseDecidedSubject(REF),
    email: (
      <CaseDecidedEmail
        publicRef={REF}
        refundCents={1834}
        note="The photos show the jar arrived broken, so we refunded the item."
        buttonUrl={ORDER_URL}
      />
    ),
  },
  {
    key: 'dispute-opened',
    subject: disputeOpenedSubject(REF),
    email: (
      <DisputeOpenedEmail
        shopName={SHOP}
        publicRef={REF}
        reason="product_not_received"
        dueBy="Tuesday, December 23"
        buttonUrl="https://theblacqlist.com/dashboard/orders"
      />
    ),
  },
]

export async function ShopSellerEmailPreviews() {
  const rendered = await Promise.all(
    SHOP_SELLER_PREVIEWS.map(async (p) => ({ ...p, html: await render(p.email) }))
  )
  return (
    <section className="space-y-3" data-shop-email-previews="">
      <div>
        <h2 className="font-headline text-xl text-brand-black look-new:text-[20px] look-new:font-medium look-new:leading-[1.25] look-new:text-ink">
          Shop Seller Emails
        </h2>
        <p className="font-subhead text-sm text-charcoal-soft mt-0.5 look-new:text-base look-new:text-charcoal">
          What a seller gets after a review, a strike, a Proof Photo request, a payout change, an
          INFORM notice, a new order, the ship-by clock or a cancel. The order emails come last,
          with the shopper&apos;s emails among them. Sample words, nothing is sent.
        </p>
      </div>
      {rendered.map((p) => (
        <details
          key={p.key}
          className={`${PANEL} look-new:overflow-hidden`}
          data-shop-email={p.key}
        >
          <summary
            className={`cursor-pointer px-4 py-3 font-subhead text-sm font-semibold text-brand-black look-new:min-h-11 look-new:text-base look-new:text-ink ${FOCUS_RING}`}
          >
            {p.subject}
          </summary>
          <iframe
            title={`${p.subject} Preview`}
            srcDoc={p.html}
            sandbox=""
            className="w-full h-[900px] border-0 bg-[#F5F5F0]"
          />
        </details>
      ))}
    </section>
  )
}
