import Link from 'next/link'
import { Suspense } from 'react'

import { DoneNotice } from '@/components/marketplace/orders/DoneNotice'
import { feeHint } from '@/components/marketplace/orders/OrderBits'
import { Disclosure } from '@/components/signed-in/kit/Disclosure'
import { Notice } from '@/components/signed-in/kit/Notice'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { BTN_SECONDARY, PAGE, TEXT_LINK, shortDate } from '@/components/signed-in/member/look'
import { BLOCK, BLOCK_TITLE } from '@/components/signed-in/owner/OwnerHome'
import {
  Address,
  Block,
  ItemRows,
  MoneyLines,
  OrderState,
  TrackingLine,
  type OrderItem,
  type ShipTo,
} from '@/components/signed-in/shop/OrderBlocks'
import { MarkShipped, NewShipDate, RefundOrder } from '@/components/signed-in/shop/OrderForms'
import {
  heldWords,
  itemsLine,
  orderSteps,
  payoutWords,
  type HeldBack,
  type MoneyPart,
} from '@/components/signed-in/shop/orderWords'
import { formatCartCents } from '@/lib/marketplace/cart/build'
import { addCalendarDays, latestRevisedDate, type PayoutPart } from '@/lib/marketplace/fulfilment'
import { easternDate, formatShipBy } from '@/lib/marketplace/orders/businessDays'
import type { TimelinePart } from '@/lib/marketplace/orders/sellerOrderView'

export type DetailPart = MoneyPart &
  PayoutPart &
  Omit<TimelinePart, 'paid_at'> & {
    id: string
    ship_by: string | null
    revised_ship_by: string | null
    carrier: string | null
    tracking_number: string | null
  }

/** "Dec 14" on the Eastern day, as every Shop date is. */
const day = (at: string | null, now: Date) =>
  at ? shortDate(`${easternDate(new Date(at))}T12:00:00Z`, now) : ''

/**
 * Ticket 430: one Shop order, board v3's 'odetail' frame.
 * app/dashboard/orders/[id]/page.tsx loads the rows.
 */
export function OrderDetailView({
  part,
  publicRef,
  paidAt,
  items,
  shipTo,
  openCase,
  openDispute,
  owedCents,
  held,
  threadHref,
  casesHref,
  listHref,
  leftCents,
  requestKey,
  now,
}: {
  part: DetailPart
  publicRef: string
  paidAt: string | null
  items: OrderItem[]
  shipTo: ShipTo | null
  openCase: boolean
  openDispute: boolean
  owedCents: number
  /** Money kept back from this payout for a case or card dispute (486). */
  held: HeldBack | null
  threadHref: string | null
  casesHref: string
  listHref: string
  /** What is left to refund, tax included. */
  leftCents: number
  requestKey: string
  now: Date
}) {
  const today = easternDate(now)
  const toShip = part.fulfillment_status === 'to_ship'
  const steps = orderSteps({ ...part, paid_at: paidAt })
  const canRefund =
    ['shipped', 'delivered', 'digital_ready'].includes(part.fulfillment_status) && leftCents > 0

  return (
    <div className={`${PAGE} !max-w-[1080px] pb-16`} data-testid="order-detail">
      <PageHeader
        title={`Order ${publicRef}`}
        id="order-ref"
        sub={`${itemsLine(items.map((i) => i.title))}${paidAt ? ` · Placed ${day(paidAt, now)}` : ''}`}
        back={{ href: listHref, label: 'Shop Orders' }}
        actions={<OrderState part={part} today={today} />}
      />

      <Suspense fallback={null}>
        <DoneNotice surface="kit" />
      </Suspense>

      {(openCase || openDispute) && (
        <div data-testid="order-hold">
          <Notice
            tone="problem"
            title={
              openCase
                ? 'The Shopper Asked for Help with This Order'
                : 'This Order Has an Open Card Dispute'
            }
            action={
              <Link href={casesHref} className={BTN_SECONDARY}>
                Open Cases
              </Link>
            }
          >
            The payout waits until it is settled.
          </Notice>
        </div>
      )}

      <section aria-labelledby="order-steps" className={`${BLOCK} grid gap-4`}>
        <h2 id="order-steps" className={BLOCK_TITLE}>
          Order Steps
        </h2>
        <ol
          className="m-0 grid list-none grid-cols-2 gap-x-4 gap-y-5 p-0 md:auto-cols-fr md:grid-flow-col md:grid-cols-none"
          data-testid="order-timeline"
        >
          {steps.map((s) => (
            <li
              key={s.key}
              className="flex min-w-0 items-start gap-3"
              data-step={s.key}
              data-done={s.done ? 'true' : 'false'}
            >
              <span
                className={`mt-1.5 size-3 shrink-0 rounded-full ${s.done ? 'bg-ink' : 'border-2 border-[#85838A] bg-white'}`}
                aria-hidden="true"
              />
              <span className="grid min-w-0">
                <span
                  className={`font-subhead text-base text-ink ${s.done ? 'font-semibold' : ''}`}
                >
                  {s.label}
                </span>
                <span className="font-subhead text-sm text-charcoal">
                  {s.at ? day(s.at, now) : s.done ? 'Done' : 'Not Yet'}
                </span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid min-w-0 gap-6">
          <Block id="order-items-title" title="Items">
            <ItemRows items={items} prices />
          </Block>

          {toShip && (
            <Block
              id="order-ship"
              title="Ship This Order"
              sub={
                part.ship_by
                  ? `Ship by ${formatShipBy(part.revised_ship_by ?? part.ship_by)}.${
                      part.revised_ship_by ? ' This is the new date. We told the shopper.' : ''
                    }`
                  : undefined
              }
            >
              <MarkShipped partId={part.id} />
              {part.ship_by && !part.revised_ship_by && today <= part.ship_by && (
                <div className="border-t border-[#E7E6EB] pt-2">
                  <Disclosure label="Need More Time?">
                    <NewShipDate
                      partId={part.id}
                      min={addCalendarDays(part.ship_by, 1)}
                      max={latestRevisedDate(part.ship_by)}
                    />
                  </Disclosure>
                </div>
              )}
            </Block>
          )}

          {part.tracking_number && (
            <Block id="order-tracking" title="Tracking">
              <TrackingLine carrier={part.carrier} tracking={part.tracking_number} />
            </Block>
          )}

          {canRefund && (
            <section
              aria-label="Refund the Shopper"
              className={`${BLOCK} !py-3`}
              data-testid="seller-refund"
            >
              <Disclosure label="Refund the Shopper">
                <RefundOrder partId={part.id} leftCents={leftCents} requestKey={requestKey} />
              </Disclosure>
            </section>
          )}
        </div>

        <div className="grid min-w-0 gap-6">
          {shipTo && (
            <Block id="order-ship-to" title="Ship To" testId="order-ship-to">
              <Address to={shipTo} />
            </Block>
          )}

          <Block id="order-money" title="Your Money">
            <MoneyLines part={part} />
            <div className="grid gap-2 font-body text-base text-charcoal">
              <p className="font-subhead font-semibold text-ink" data-testid="order-payout-state">
                {openCase || openDispute
                  ? `On Hold: Open ${openCase ? 'Request' : 'Card Dispute'}`
                  : payoutWords(part, now)}
              </p>
              {part.refunded_cents > 0 && (
                <p>The shopper got {formatCartCents(part.refunded_cents)} back, tax included.</p>
              )}
              {owedCents > 0 && (
                <p data-testid="order-owed">
                  Owed Back: {formatCartCents(owedCents)}, taken from your next payout.
                </p>
              )}
              {held && <p data-testid="order-held">{heldWords(held)}</p>}
              <p data-testid="order-fee-hint">{feeHint(part.fee_bps)}</p>
            </div>
          </Block>

          <Block id="order-more" title="More for This Order">
            {(toShip || threadHref) && (
              <div className="grid justify-items-start">
                {toShip && (
                  <Link
                    href={`/packing-slip/${part.id}`}
                    target="_blank"
                    className={TEXT_LINK}
                    data-testid="order-slip"
                  >
                    Print Packing Slip
                  </Link>
                )}
                {threadHref && (
                  <Link href={threadHref} className={TEXT_LINK} data-testid="order-message">
                    Messages with This Shopper
                  </Link>
                )}
              </div>
            )}
            {!threadHref && (
              <p className="font-body text-base text-charcoal" data-testid="order-no-thread">
                Questions from the shopper about this order come through Ask for Help and show under
                Cases.
              </p>
            )}
          </Block>
        </div>
      </div>
    </div>
  )
}
