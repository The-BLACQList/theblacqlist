import Link from 'next/link'
import { Suspense, type ReactNode } from 'react'

import type { SellerCase, SellerDispute } from '@/app/dashboard/orders/Cases'
import { FOCUS_RING, actionName } from '@/components/account/refresh/look'
import { DoneNotice } from '@/components/marketplace/orders/DoneNotice'
import { Disclosure } from '@/components/signed-in/kit/Disclosure'
import { EmptyState } from '@/components/signed-in/kit/EmptyState'
import { FilterTabs } from '@/components/signed-in/kit/FilterTabs'
import { fieldClass } from '@/components/signed-in/kit/FormSection'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { StatusPill } from '@/components/signed-in/kit/StatusPill'
import { Tag } from '@/components/signed-in/kit/Tag'
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
  PAGE,
  TEXT_LINK,
  shortDate,
} from '@/components/signed-in/member/look'
import { BLOCK, BLOCK_TITLE } from '@/components/signed-in/owner/OwnerHome'
import {
  Address,
  ItemRows,
  OrderState,
  TrackingLine,
  type OrderItem,
  type ShipTo,
} from '@/components/signed-in/shop/OrderBlocks'
import {
  AnswerCase,
  DisputeNote,
  MarkShipped,
  NewShipDate,
  RefundCase,
  RefundOrder,
} from '@/components/signed-in/shop/OrderForms'
import { PageChips } from '@/components/signed-in/shop/PageChips'
import { moneyLines, payoutWords, type MoneyPart } from '@/components/signed-in/shop/orderWords'
import { CASE_KIND_LABEL } from '@/lib/email/templates/shop-buyer-protection'
import { formatCartCents } from '@/lib/marketplace/cart/build'
import { addCalendarDays, latestRevisedDate, type PayoutPart } from '@/lib/marketplace/fulfilment'
import { easternDate, formatShipBy } from '@/lib/marketplace/orders/businessDays'

export type OrdersTab = 'to_ship' | 'shipped' | 'cases'

export type ListPart = MoneyPart &
  PayoutPart & {
    id: string
    ship_by: string | null
    revised_ship_by: string | null
    carrier: string | null
    tracking_number: string | null
  }

export interface OrderEntry {
  part: ListPart
  publicRef: string
  paidAt: string | null
  items: OrderItem[]
  shipTo: ShipTo | null
  /** "Request" or "Card Dispute" while the payout is on hold. */
  hold: string | null
  owedCents: number
  leftCents: number
  requestKey: string
}

const HEAD = {
  title: 'Shop Orders',
  sub: 'Ship each order by its date and add the tracking number. Your payout starts when it ships.',
}

/** Selling is not open yet: one line, no list. */
export function OrdersClosed() {
  return (
    <div className={PAGE}>
      <PageHeader eyebrow="My Business" title={HEAD.title} />
      <EmptyState
        title="Selling Is Not Open Yet"
        body="We will email you when selling in the Shop opens."
      />
    </div>
  )
}

/**
 * Ticket 430: Shop Orders in the new look. Each order is one card with what is
 * in it, where it ships and its payout; Mark Shipped opens in place, and the
 * steps and the money breakdown are on the order's own page.
 */
export function OrdersView({
  pages,
  chosen,
  tab,
  q,
  toShipCount,
  caseCount,
  slips,
  entries,
  cases,
  disputes,
  href,
  now,
}: {
  pages: { id: string; name: string }[]
  chosen: { id: string; name: string }
  tab: OrdersTab
  q: string
  toShipCount: number
  caseCount: number
  slips: { href: string; label: string } | null
  entries: OrderEntry[]
  cases: SellerCase[]
  disputes: SellerDispute[]
  href: (tab: OrdersTab) => string
  now: Date
}) {
  return (
    <div className={`${PAGE} pb-16`} data-testid="orders-page">
      <PageHeader
        eyebrow="My Business"
        title={HEAD.title}
        sub={HEAD.sub}
        actions={
          slips && (
            <Link
              href={slips.href}
              target="_blank"
              className={BTN_PRIMARY}
              data-testid="orders-print-slips"
            >
              {slips.label}
            </Link>
          )
        }
      />

      <Suspense fallback={null}>
        <DoneNotice />
      </Suspense>

      <PageChips
        pages={pages}
        currentId={chosen.id}
        hrefFor={(id) => `/dashboard/orders?listing=${id}`}
      />

      <div data-testid="orders-tabs">
        <FilterTabs
          label="Order Tabs"
          tabs={[
            {
              label: 'To Ship',
              href: href('to_ship'),
              ...(toShipCount ? { count: toShipCount } : {}),
            },
            { label: 'Shipped', href: href('shipped') },
            { label: 'Cases', href: href('cases'), ...(caseCount ? { count: caseCount } : {}) },
          ]}
          current={href(tab)}
          keepEmpty
        />
      </div>

      {tab !== 'cases' && (entries.length > 0 || q) && (
        <form method="get" role="search" className="grid gap-1.5" data-testid="orders-search">
          <input type="hidden" name="listing" value={chosen.id} />
          <input type="hidden" name="tab" value={tab} />
          <label htmlFor="orders-q" className="font-subhead text-base font-semibold text-ink">
            Search Orders
          </label>
          <p id="orders-q-hint" className="font-subhead text-sm text-charcoal">
            By order number, item or name.
          </p>
          <div className="flex items-center gap-3">
            <input
              id="orders-q"
              type="search"
              name="q"
              defaultValue={q}
              aria-describedby="orders-q-hint"
              className={fieldClass(false)}
            />
            <button type="submit" className={`${BTN_SECONDARY} shrink-0`}>
              Search
            </button>
          </div>
        </form>
      )}

      {q && (
        <p
          className="flex flex-wrap items-center gap-x-3 font-body text-base text-ink"
          data-testid="orders-search-note"
        >
          <span>
            {entries.length === 1 ? '1 Order Matches' : `${entries.length || 'No'} Orders Match`} “
            {q}”.
          </span>
          <Link href={href(tab)} className={TEXT_LINK}>
            Clear Search
          </Link>
        </p>
      )}

      {tab === 'cases' && <CasesList listingId={chosen.id} cases={cases} disputes={disputes} />}

      {tab !== 'cases' && entries.length === 0 && (
        <div data-testid="orders-empty">
          <EmptyState
            title={
              q
                ? 'No Orders Match That Search'
                : tab === 'to_ship'
                  ? 'Nothing to Ship Right Now'
                  : 'No Shipped Orders Yet'
            }
            body={
              q
                ? 'Try the order number, an item or the shopper’s name.'
                : 'New orders show here, and we email you when one comes in.'
            }
          />
        </div>
      )}

      {tab !== 'cases' && entries.length > 0 && (
        <ul className="m-0 grid list-none gap-4 p-0">
          {entries.map((e) => (
            <OrderCard key={e.part.id} entry={e} now={now} />
          ))}
        </ul>
      )}
    </div>
  )
}

function OrderCard({ entry, now }: { entry: OrderEntry; now: Date }) {
  const { part, publicRef, paidAt, items, shipTo, hold, owedCents, leftCents, requestKey } = entry
  const today = easternDate(now)
  const toShip = part.fulfillment_status === 'to_ship'
  const name = `Order ${publicRef}`
  const detail = `/dashboard/orders/${part.id}`
  const canRefund =
    ['shipped', 'delivered', 'digital_ready'].includes(part.fulfillment_status) && leftCents > 0
  const when = [
    toShip && part.ship_by
      ? `Ship by ${formatShipBy(part.revised_ship_by ?? part.ship_by)}${part.revised_ship_by ? ', the new date' : ''}`
      : null,
    paidAt ? `Placed ${shortDate(`${easternDate(new Date(paidAt))}T12:00:00Z`, now)}` : null,
  ].filter(Boolean)
  return (
    <li className={`${BLOCK} grid gap-4`} data-testid="order-part">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="grid min-w-0 gap-1">
          <h2 className={BLOCK_TITLE}>
            <Link
              href={detail}
              className={`inline-flex min-h-11 items-center underline-offset-4 hover:underline ${FOCUS_RING}`}
              data-testid="order-open"
            >
              {name}
            </Link>
          </h2>
          {when.length > 0 && (
            <p className="font-subhead text-sm text-charcoal">{when.join(' · ')}</p>
          )}
        </div>
        <OrderState part={part} today={today} />
      </div>

      <div className="grid gap-4 md:grid-cols-2 md:gap-6">
        <ItemRows items={items} />
        {shipTo && (
          <div className="grid content-start gap-1" data-testid="order-ship-to">
            <p className="font-subhead text-sm text-charcoal">Ship To</p>
            <Address to={shipTo} />
          </div>
        )}
      </div>

      {part.tracking_number && (
        <TrackingLine carrier={part.carrier} tracking={part.tracking_number} />
      )}

      <p className="font-body text-base text-charcoal">
        <span className="font-subhead font-semibold text-ink">
          Your Payout {formatCartCents(moneyLines(part).payout)}
        </span>
        {' · '}
        <span data-testid="order-payout-state">
          {hold ? `On Hold: Open ${hold}` : payoutWords(part, now)}
        </span>
        {owedCents > 0 && (
          <span className="block" data-testid="order-owed">
            Owed Back: {formatCartCents(owedCents)}, taken from your next payout.
          </span>
        )}
      </p>

      {(toShip || canRefund) && (
        <div
          className="border-t border-[#E7E6EB] pt-2"
          data-testid={canRefund ? 'seller-refund' : undefined}
        >
          {toShip ? (
            <Disclosure label="Mark Shipped" item={name}>
              <MarkShipped partId={part.id} item={name} />
              {part.ship_by && !part.revised_ship_by && today <= part.ship_by && (
                <NewShipDate
                  partId={part.id}
                  min={addCalendarDays(part.ship_by, 1)}
                  max={latestRevisedDate(part.ship_by)}
                  item={name}
                />
              )}
            </Disclosure>
          ) : (
            <Disclosure label="Refund the Shopper" item={name}>
              <RefundOrder
                partId={part.id}
                leftCents={leftCents}
                requestKey={requestKey}
                item={name}
              />
            </Disclosure>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#E7E6EB] pt-4">
        <Link
          href={detail}
          className={BTN_SECONDARY}
          aria-label={actionName('View Order', publicRef)}
        >
          View Order
        </Link>
        {toShip && (
          <Link
            href={`/packing-slip/${part.id}`}
            target="_blank"
            className={TEXT_LINK}
            aria-label={actionName('Print Packing Slip', name)}
          >
            Print Packing Slip
          </Link>
        )}
      </div>
    </li>
  )
}

// ─── Cases ───────────────────────────────────────────────────────────────────

const day = (iso: string) => formatShipBy(easternDate(new Date(iso)))

/** Stripe's reason codes, in words. */
const DISPUTE_REASON: Record<string, string> = {
  fraudulent: 'The cardholder says they did not make this purchase.',
  product_not_received: 'The shopper says it never arrived.',
  product_unacceptable: 'The shopper says it was not as described.',
  duplicate: 'The shopper says they were charged twice.',
  subscription_canceled: 'The shopper says they canceled.',
  credit_not_processed: 'The shopper says a refund never came.',
}

function CaseCard({
  title,
  sub,
  badge,
  testId,
  children,
}: {
  title: string
  sub: string
  badge: ReactNode
  testId: string
  children: ReactNode
}) {
  return (
    <li className={`${BLOCK} grid gap-4`} data-testid={testId}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="grid min-w-0 gap-1">
          <h2 className={BLOCK_TITLE}>{title}</h2>
          <p className="font-body text-base text-charcoal">{sub}</p>
        </div>
        {badge}
      </div>
      {children}
    </li>
  )
}

function Said({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 rounded-xl bg-[#F4F4F7] p-4">
      <h3 className="font-subhead text-base font-semibold text-ink">{title}</h3>
      {children}
    </div>
  )
}

export function CasesList({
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
      <div data-testid="orders-cases-empty">
        <EmptyState
          title="No Open Cases"
          body="When a shopper reports a problem with an order, it shows here for you to answer."
        />
      </div>
    )
  }
  return (
    <ul className="m-0 grid list-none gap-4 p-0">
      {disputes.map((d) => (
        <CaseCard
          key={d.id}
          testId="seller-dispute"
          title={`Card Dispute on Order ${d.publicRef}`}
          sub={
            (d.reason && DISPUTE_REASON[d.reason]) ||
            'The shopper asked their bank to reverse the charge.'
          }
          badge={<Tag>{formatCartCents(d.amountCents)}</Tag>}
        >
          <p className="font-body text-base text-charcoal">
            Your payout on this order is on hold until the bank decides. Tell us what you know, and
            our team sends it to the bank with the order record.
            {d.evidenceDueBy && !d.submitted && <> We need it by {day(d.evidenceDueBy)}.</>}
          </p>
          {d.submitted ? (
            <p className="font-body text-base text-ink">
              Our team sent the evidence. We&rsquo;ll email you the result.
            </p>
          ) : (
            <DisputeNote
              disputeId={d.id}
              listingId={listingId}
              note={d.note}
              item={`Order ${d.publicRef}`}
            />
          )}
        </CaseCard>
      ))}

      {cases.map((c) => {
        const canAnswer = !c.escalated_at && c.status === 'open'
        const cancel = c.kind === 'cancel_request'
        const item = `Order ${c.publicRef}`
        const refund = (
          <RefundCase caseId={c.id} leftCents={c.leftCents} cancel={cancel} item={item} />
        )
        return (
          <CaseCard
            key={c.id}
            testId="seller-case"
            title={`${CASE_KIND_LABEL[c.kind]}: Order ${c.publicRef}`}
            sub={
              c.escalated_at
                ? 'Our team is deciding.'
                : c.status === 'seller_responded'
                  ? 'You answered.'
                  : `Answer by ${day(c.respond_by)}.`
            }
            badge={<StatusPill status="held" kind="waiting" label="Payout On Hold" />}
          >
            <Said title="The Shopper Says">
              <p className="whitespace-pre-line font-body text-base text-ink [overflow-wrap:anywhere]">
                {c.buyer_note}
              </p>
              {c.photoUrls.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {c.photoUrls.map((u, i) => (
                    <a
                      key={u}
                      href={u}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`block rounded-lg ${FOCUS_RING}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed links */}
                      <img
                        src={u}
                        alt={`Photo ${i + 1} From the Shopper, ${item}`}
                        className="size-20 rounded-lg object-cover"
                      />
                    </a>
                  ))}
                </div>
              )}
            </Said>
            {c.seller_note && (
              <Said title="Your Answer">
                <p className="whitespace-pre-line font-body text-base text-ink [overflow-wrap:anywhere]">
                  {c.seller_note}
                </p>
              </Said>
            )}
            <p className="font-body text-base text-charcoal">
              {cancel
                ? 'The shopper asked to cancel before it ships. Cancel to refund them in full, or answer if it’s already on its way.'
                : 'Refund the shopper, or answer with what you can do. If you don’t agree, the shopper can ask our team to decide.'}
            </p>
            {canAnswer && <AnswerCase caseId={c.id} item={item} />}
            <div className={canAnswer ? 'border-t border-[#E7E6EB] pt-4' : ''}>{refund}</div>
          </CaseCard>
        )
      })}
    </ul>
  )
}
