import type { ReactElement } from 'react'
import { render } from '@react-email/components'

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
  OrderPlacedEmail,
  SellerNewOrderEmail,
  newOrderSubject,
  orderHeldSubject,
  orderPlacedSubject,
} from '@/lib/email/templates/shop-order'

// Tickets 223 and 224: the Shop seller emails, rendered with sample words so the
// founder can read them before a real seller gets one. Nothing is sent here.

const PRODUCT = 'Shea Butter Body Cream'
const SHOP = 'Golden Hour Goods'
const REF = 'BQ-7K3M9QX2'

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
]

export async function ShopSellerEmailPreviews() {
  const rendered = await Promise.all(
    SHOP_SELLER_PREVIEWS.map(async (p) => ({ ...p, html: await render(p.email) }))
  )
  return (
    <section className="space-y-3" data-shop-email-previews="">
      <div>
        <h2 className="font-headline text-xl text-brand-black">Shop Seller Emails</h2>
        <p className="font-subhead text-sm text-charcoal-soft mt-0.5">
          What a seller gets after a review, a strike, a Proof Photo request, a payout change, an INFORM notice or a new order. The order emails come last, with the shopper&apos;s receipt.
          Sample words, nothing is sent.
        </p>
      </div>
      {rendered.map((p) => (
        <details key={p.key} className="rounded-xl border border-charcoal/10 bg-white" data-shop-email={p.key}>
          <summary className="cursor-pointer px-4 py-3 font-subhead text-sm font-semibold text-brand-black">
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
