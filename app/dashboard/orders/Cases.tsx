import { CASE_KIND_LABEL, type CaseKind } from '@/lib/email/templates/shop-buyer-protection'
import { formatCartCents } from '@/lib/marketplace/cart/build'
import { easternDate, formatShipBy } from '@/lib/marketplace/orders/businessDays'
import { AnswerCaseForm, DisputeNoteForm, RefundCaseForm } from '@/components/marketplace/orders/ProtectionForms'

// Ticket 228. The Cases tab on Shop Orders: the shopper's open requests for
// help (answer, or refund) and the card disputes on this page's orders (a
// note for the bank, which our team sends with the evidence).

export interface SellerCase {
  id: string
  kind: CaseKind
  status: string
  buyer_note: string
  seller_note: string | null
  respond_by: string
  escalated_at: string | null
  photoUrls: string[]
  publicRef: string
  leftCents: number
}

export interface SellerDispute {
  id: string
  publicRef: string
  amountCents: number
  reason: string | null
  evidenceDueBy: string | null
  submitted: boolean
  note: string | null
}

const CARD = 'rounded-xl border border-charcoal/10 bg-white p-5'
const day = (iso: string) => formatShipBy(easternDate(new Date(iso)))

/** Stripe's reason codes, in words. */
const DISPUTE_REASON: Record<string, string> = {
  fraudulent: 'The Cardholder Says They Did Not Make This Purchase',
  product_not_received: 'The Shopper Says It Never Arrived',
  product_unacceptable: 'The Shopper Says It Was Not as Described',
  duplicate: 'The Shopper Says They Were Charged Twice',
  subscription_canceled: 'The Shopper Says They Canceled',
  credit_not_processed: 'The Shopper Says a Refund Never Came',
}

export function CasesPanel({
  listingId,
  cases,
  disputes,
}: {
  listingId: string
  cases: SellerCase[]
  disputes: SellerDispute[]
}) {
  if (cases.length === 0 && disputes.length === 0) {
    return (
      <div className={CARD} data-testid="orders-cases-empty">
        <p className="font-subhead text-base font-bold text-brand-black">No Open Cases</p>
        <p className="mt-1 font-body text-sm text-charcoal-soft">
          When a shopper reports a problem with an order, it shows here for you to answer.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {disputes.map((d) => (
        <section key={d.id} className={`${CARD} border-red-200`} data-testid="seller-dispute">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-subhead text-sm font-bold text-brand-black">Card Dispute on Order {d.publicRef}</p>
              <p className="font-body text-xs text-charcoal-soft">
                {(d.reason && DISPUTE_REASON[d.reason]) ?? 'The Shopper Asked Their Bank to Reverse the Charge'}
              </p>
            </div>
            <span className="rounded-full bg-red-100 px-3 py-1 font-subhead text-xs font-bold text-red-800">
              {formatCartCents(d.amountCents)}
            </span>
          </div>
          <p className="mt-3 font-body text-sm text-charcoal">
            Your payout on this order is on hold until the bank decides. Tell us what you know, and our team sends it to
            the bank with the order record.
            {d.evidenceDueBy && !d.submitted && <> We need it by {day(d.evidenceDueBy)}.</>}
          </p>
          <div className="mt-4">
            {d.submitted ? (
              <p className="font-body text-sm text-charcoal-soft">Our team sent the evidence. We&apos;ll email you the result.</p>
            ) : (
              <DisputeNoteForm disputeId={d.id} listingId={listingId} note={d.note} />
            )}
          </div>
        </section>
      ))}

      {cases.map((c) => (
        <section key={c.id} className={CARD} data-testid="seller-case">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-subhead text-sm font-bold text-brand-black">
                {CASE_KIND_LABEL[c.kind]}: Order {c.publicRef}
              </p>
              <p className="font-body text-xs text-charcoal-soft">
                {c.escalated_at
                  ? 'Our Team Is Deciding'
                  : c.status === 'seller_responded'
                    ? 'You Answered'
                    : `Answer by ${day(c.respond_by)}`}
              </p>
            </div>
            <span className="rounded-full bg-amber-gold/30 px-3 py-1 font-subhead text-xs font-bold text-brand-black">
              Payout On Hold
            </span>
          </div>

          <div className="mt-3 rounded-lg bg-off-white p-3">
            <p className="font-subhead text-xs font-semibold text-charcoal">The Shopper Says</p>
            <p className="mt-1 whitespace-pre-line font-body text-sm text-brand-black">{c.buyer_note}</p>
            {c.photoUrls.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {c.photoUrls.map((u, i) => (
                  <a key={u} href={u} target="_blank" rel="noopener noreferrer" className="block">
                    {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed links */}
                    <img src={u} alt={`Shopper Photo ${i + 1}`} className="size-20 rounded-md object-cover" />
                  </a>
                ))}
              </div>
            )}
          </div>

          {c.seller_note && (
            <div className="mt-3 rounded-lg border border-hairline p-3">
              <p className="font-subhead text-xs font-semibold text-charcoal">Your Answer</p>
              <p className="mt-1 whitespace-pre-line font-body text-sm text-brand-black">{c.seller_note}</p>
            </div>
          )}

          <div className="mt-4 space-y-4 border-t border-charcoal/10 pt-4">
            {c.kind === 'cancel_request' ? (
              <p className="font-body text-sm text-charcoal">
                The shopper asked to cancel before it ships. Cancel to refund them in full, or answer if it&apos;s already
                on its way.
              </p>
            ) : (
              <p className="font-body text-sm text-charcoal">
                Refund the shopper, or answer with what you can do. If you don&apos;t agree, the shopper can ask our team
                to decide.
              </p>
            )}
            <RefundCaseForm caseId={c.id} leftCents={c.leftCents} cancel={c.kind === 'cancel_request'} />
            {!c.escalated_at && c.status === 'open' && <AnswerCaseForm caseId={c.id} />}
          </div>
        </section>
      ))}
    </div>
  )
}
