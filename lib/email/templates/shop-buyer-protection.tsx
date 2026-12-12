import { Box, P, ShopSellerLayout } from './shop-seller'

// Ticket 228. The emails buyer protection sends: a refund, a case opened, the
// seller's answer, the decision, digital files ready, the download limit, and
// a card dispute (seller and admin). Previews on /admin/email-preview.

const SITE = 'https://theblacqlist.com'

const money = (cents: number) => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })

export type CaseKind = 'not_received' | 'not_as_described' | 'cancel_request'

export const CASE_KIND_LABEL: Record<CaseKind, string> = {
  not_received: 'Order Not Received',
  not_as_described: 'Item Not as Described',
  cancel_request: 'Request to Cancel',
}

const ordersUrl = (siteUrl: string) => `${siteUrl}/dashboard/orders`

// ─── Shopper ─────────────────────────────────────────────────────────────────

export const refundedSubject = (shopName: string) => `${shopName} Refunded Part of Your Order`

export function RefundedEmail({
  shopName,
  publicRef,
  amountCents,
  full,
  orderUrl,
}: {
  shopName: string
  publicRef: string
  amountCents: number
  /** True when this refund leaves nothing more to refund on the part. */
  full: boolean
  orderUrl: string
}) {
  return (
    <ShopSellerLayout
      preview={`${money(amountCents)} is on its way back to you for order ${publicRef}.`}
      eyebrow="Refunded"
      heading={`${shopName} refunded ${money(amountCents)}.`}
      buttonLabel="View Your Order"
      buttonUrl={orderUrl}
    >
      <P>
        {full
          ? `Your part of order ${publicRef} from ${shopName} is refunded in full.`
          : `Part of your order ${publicRef} from ${shopName} is refunded.`}
      </P>
      <Box label="Refund">{money(amountCents)} to the card you paid with, including the matching tax</Box>
      <P>Refunds usually show on your statement in 5 to 10 business days.</P>
    </ShopSellerLayout>
  )
}

export const caseReplySubject = (publicRef: string) => `The Shop Answered About Order ${publicRef}`

export function CaseReplyEmail({
  shopName,
  publicRef,
  sellerNote,
  orderUrl,
}: {
  shopName: string
  publicRef: string
  sellerNote: string
  orderUrl: string
}) {
  return (
    <ShopSellerLayout
      preview={`${shopName} answered your request about order ${publicRef}.`}
      eyebrow="Shop Answer"
      heading={`${shopName} answered your request.`}
      buttonLabel="View Your Order"
      buttonUrl={orderUrl}
    >
      <Box label={`From ${shopName}`}>{sellerNote}</Box>
      <P>
        If this doesn&apos;t settle it, open your order and choose Ask The BLACQList to Decide. Our team reads both sides
        and decides.
      </P>
    </ShopSellerLayout>
  )
}

export const caseDecidedSubject = (publicRef: string) => `Our Decision on Order ${publicRef}`

export function CaseDecidedEmail({
  publicRef,
  refundCents,
  note,
  buttonUrl,
  forSeller = false,
}: {
  publicRef: string
  /** 0 when there is no refund. */
  refundCents: number
  note: string | null
  buttonUrl: string
  forSeller?: boolean
}) {
  const who = forSeller ? 'the shopper' : 'you'
  return (
    <ShopSellerLayout
      preview={`We decided the request about order ${publicRef}.`}
      eyebrow="Decision"
      heading={refundCents > 0 ? `We refunded ${who} ${money(refundCents)}.` : 'We closed the request without a refund.'}
      buttonLabel={forSeller ? 'View Shop Orders' : 'View Your Order'}
      buttonUrl={buttonUrl}
    >
      <P>Our team read the request about order {publicRef} and what each side sent.</P>
      {note ? <Box label="Why">{note}</Box> : null}
      {refundCents > 0 && forSeller ? (
        <P>The refund comes from the payout for this order, or from a future payout if it has already gone out.</P>
      ) : null}
      {refundCents > 0 && !forSeller ? <P>Refunds usually show on your statement in 5 to 10 business days.</P> : null}
    </ShopSellerLayout>
  )
}

export const digitalReadySubject = (publicRef: string) => `Your Downloads for Order ${publicRef} Are Ready`

export function DigitalReadyEmail({
  publicRef,
  files,
  maxDownloads,
  orderUrl,
}: {
  publicRef: string
  /** Item titles. */
  files: string[]
  maxDownloads: number
  orderUrl: string
}) {
  return (
    <ShopSellerLayout
      preview={`Download your files from order ${publicRef}.`}
      eyebrow="Downloads"
      heading="Your files are ready."
      buttonLabel="Go to Your Downloads"
      buttonUrl={orderUrl}
    >
      <Box label="Items">{files.join(', ')}</Box>
      <P>
        Each item can be downloaded {maxDownloads} times from your order page. Once you download an item, it can be
        refunded when the file is faulty or not as described.
      </P>
    </ShopSellerLayout>
  )
}

export const downloadLimitSubject = (publicRef: string) => `Download Limit Reached on Order ${publicRef}`

export function DownloadLimitEmail({ publicRef, item, orderUrl }: { publicRef: string; item: string; orderUrl: string }) {
  return (
    <ShopSellerLayout
      preview={`You've used the downloads for ${item}.`}
      eyebrow="Downloads"
      heading="You reached the download limit."
      buttonLabel="View Your Order"
      buttonUrl={orderUrl}
    >
      <P>
        You&apos;ve downloaded {item} from order {publicRef} as many times as allowed. Contact us and we&apos;ll reset
        it.
      </P>
    </ShopSellerLayout>
  )
}

// ─── Seller ──────────────────────────────────────────────────────────────────

export const caseOpenedSubject = (publicRef: string) => `A Shopper Needs Help With Order ${publicRef}`

export function CaseOpenedEmail({
  shopName,
  publicRef,
  kind,
  buyerNote,
  respondBy,
  siteUrl = SITE,
}: {
  shopName: string
  publicRef: string
  kind: CaseKind
  buyerNote: string
  /** "Tuesday, December 16" */
  respondBy: string
  siteUrl?: string
}) {
  return (
    <ShopSellerLayout
      preview={`${CASE_KIND_LABEL[kind]} on order ${publicRef}. Please answer by ${respondBy}.`}
      eyebrow={CASE_KIND_LABEL[kind]}
      heading={`Please answer by ${respondBy}.`}
      buttonLabel="Answer the Shopper"
      buttonUrl={ordersUrl(siteUrl)}
    >
      <P>
        {shopName}, the shopper on order {publicRef} asked for help.
      </P>
      <Box label="From the Shopper">{buyerNote}</Box>
      <P>
        You can refund, or answer with what you know. If you haven&apos;t answered by {respondBy}, our team decides.
        The payout for this order waits until the request is closed.
      </P>
    </ShopSellerLayout>
  )
}

export const sellerRefundSubject = (publicRef: string) => `You Refunded Order ${publicRef}`

export function SellerRefundEmail({
  shopName,
  publicRef,
  amountCents,
  owedCents,
  canceled = false,
  siteUrl = SITE,
}: {
  shopName: string
  publicRef: string
  amountCents: number
  /** Taken from a future payout (fees-and-payouts §7). */
  owedCents: number
  /** The refund closed a part that had not shipped (a lost card dispute). */
  canceled?: boolean
  siteUrl?: string
}) {
  return (
    <ShopSellerLayout
      preview={`${money(amountCents)} refunded on order ${publicRef}.`}
      eyebrow="Refund"
      heading={`${money(amountCents)} refunded on order ${publicRef}.`}
      buttonLabel="View Shop Orders"
      buttonUrl={ordersUrl(siteUrl)}
    >
      <P>{shopName}, the shopper is refunded. The refund comes from this order&apos;s payout.</P>
      {owedCents > 0 ? (
        <P>
          This order&apos;s payout had already gone out, so {money(owedCents)} comes off your next payout, as set out in
          the Fees and Payouts terms.
        </P>
      ) : null}
      {canceled ? <P>This order is canceled, so please don&apos;t ship it.</P> : null}
    </ShopSellerLayout>
  )
}

export const disputeOpenedSubject = (publicRef: string) => `A Card Dispute on Order ${publicRef}`

export function DisputeOpenedEmail({
  shopName,
  publicRef,
  reason,
  dueBy,
  forAdmin = false,
  buttonUrl,
}: {
  shopName: string
  publicRef: string
  /** Stripe's reason, e.g. "product_not_received". */
  reason: string
  /** "Tuesday, December 16", or null when Stripe gave no date. */
  dueBy: string | null
  forAdmin?: boolean
  buttonUrl: string
}) {
  const reasonText = reason.replace(/_/g, ' ')
  return (
    <ShopSellerLayout
      preview={`The shopper's bank opened a dispute on order ${publicRef}.`}
      eyebrow="Card Dispute"
      heading={forAdmin ? `Dispute on order ${publicRef}.` : `The shopper's bank opened a dispute.`}
      buttonLabel={forAdmin ? 'Open Cases' : 'Add Your Notes'}
      buttonUrl={buttonUrl}
    >
      <Box label="Reason Given">{reasonText}</Box>
      {forAdmin ? (
        <P>
          {shopName}&apos;s payout for this order is on hold. Send the evidence from the Cases page
          {dueBy ? ` by ${dueBy}` : ''}.
        </P>
      ) : (
        <P>
          {shopName}, the payout for order {publicRef} waits until the bank decides. Add tracking, messages or photos
          on the order, and our team sends them to the bank{dueBy ? ` before ${dueBy}` : ''}. If the bank sides with the
          shopper, the amount and the bank&apos;s fee come from your payouts.
        </P>
      )}
    </ShopSellerLayout>
  )
}
