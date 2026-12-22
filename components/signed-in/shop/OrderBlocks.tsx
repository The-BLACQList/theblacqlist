import type { ReactNode } from 'react'
import { ExternalLink } from 'lucide-react'

import { StatusPill } from '@/components/signed-in/kit/StatusPill'
import { Tag } from '@/components/signed-in/kit/Tag'
import { TEXT_LINK } from '@/components/signed-in/member/look'
import { BLOCK, BLOCK_TITLE } from '@/components/signed-in/owner/OwnerHome'
import { ORDER_STATE, moneyLines, type MoneyPart } from '@/components/signed-in/shop/orderWords'
import { formatCartCents } from '@/lib/marketplace/cart/build'
import { carrierLabel, shipByCountdown, trackingUrl } from '@/lib/marketplace/fulfilment'

/** Ticket 430: the pieces Shop Orders and Order Detail share in the new look. */

export function Block({
  id,
  title,
  sub,
  children,
  testId,
}: {
  id: string
  title: string
  sub?: ReactNode
  children?: ReactNode
  testId?: string
}) {
  return (
    <section
      aria-labelledby={id}
      className={`${BLOCK} grid content-start gap-4`}
      data-testid={testId}
    >
      <div className="grid gap-1">
        <h2 id={id} className={BLOCK_TITLE}>
          {title}
        </h2>
        {sub && <p className="font-body text-base text-charcoal">{sub}</p>}
      </div>
      {children}
    </section>
  )
}

/** A minus a screen reader says: "minus $11.20". */
function Amount({ cents }: { cents: number }) {
  if (cents >= 0) return <>{formatCartCents(cents)}</>
  return (
    <>
      <span aria-hidden="true">−{formatCartCents(-cents)}</span>
      <span className="sr-only">minus {formatCartCents(-cents)}</span>
    </>
  )
}

/** Your Money: the lines add up to Your Payout (U17). */
export function MoneyLines({ part }: { part: MoneyPart }) {
  const { lines, payout } = moneyLines(part)
  return (
    <dl className="m-0 grid gap-2 font-body text-base" data-testid="order-money">
      {lines.map((l) => (
        <div key={l.label} className="flex items-baseline justify-between gap-4">
          <dt className="text-charcoal">{l.label}</dt>
          <dd className="m-0 shrink-0 tabular-nums text-ink">
            <Amount cents={l.cents} />
          </dd>
        </div>
      ))}
      <div className="mt-1 flex items-baseline justify-between gap-4 border-t border-[#E7E6EB] pt-3 font-subhead font-semibold text-ink">
        <dt>Your Payout</dt>
        <dd className="m-0 shrink-0 tabular-nums">{formatCartCents(payout)}</dd>
      </div>
    </dl>
  )
}

export interface OrderItem {
  id: string
  title: string
  variant_label: string | null
  quantity: number
  unit_price_cents: number
  product_kind: string
}

export function ItemRows({ items, prices = false }: { items: OrderItem[]; prices?: boolean }) {
  return (
    <ul
      className="m-0 grid list-none divide-y divide-[#E7E6EB] p-0 font-body text-base"
      data-testid="order-items"
    >
      {items.map((i) => (
        <li
          key={i.id}
          className="flex flex-wrap items-baseline justify-between gap-x-4 py-2.5 first:pt-0 last:pb-0"
        >
          <span className="min-w-0 text-ink [overflow-wrap:anywhere]">
            {i.quantity} × {i.title}
            {i.variant_label && <span className="text-charcoal"> · {i.variant_label}</span>}
            {i.product_kind === 'digital' && <span className="text-charcoal"> · Digital</span>}
          </span>
          {prices && (
            <span className="shrink-0 tabular-nums text-ink">
              {formatCartCents(i.unit_price_cents * i.quantity)}
            </span>
          )}
        </li>
      ))}
    </ul>
  )
}

export interface ShipTo {
  name: string
  lines: string[]
}

export function Address({ to }: { to: ShipTo }) {
  return (
    <address className="font-body text-base not-italic text-ink [overflow-wrap:anywhere]">
      {to.name}
      {to.lines.map((l) => (
        <span key={l} className="block">
          {l}
        </span>
      ))}
    </address>
  )
}

/** When it ships is a fact, so a tag (U09). Late waits on the seller, so a pill. */
export function OrderState({
  part,
  today,
}: {
  part: { fulfillment_status: string; ship_by: string | null; revised_ship_by: string | null }
  today: string
}) {
  if (part.fulfillment_status === 'to_ship' && part.ship_by) {
    const words = shipByCountdown(
      { ship_by: part.ship_by, revised_ship_by: part.revised_ship_by },
      today
    )
    const late = (part.revised_ship_by ?? part.ship_by) < today
    return (
      <span data-testid="order-status" className="inline-flex">
        {late ? <StatusPill status="late" kind="waiting" label={words} /> : <Tag>{words}</Tag>}
      </span>
    )
  }
  const state = ORDER_STATE[part.fulfillment_status]
  return (
    <span data-testid="order-status" className="inline-flex">
      {state ? (
        <StatusPill status={part.fulfillment_status} kind={state.kind} label={state.label} />
      ) : (
        <Tag>Open</Tag>
      )}
    </span>
  )
}

export function TrackingLine({ carrier, tracking }: { carrier: string | null; tracking: string }) {
  const url = trackingUrl(carrier, tracking)
  return (
    <p className="flex flex-wrap items-center gap-x-2 font-body text-base text-ink">
      {carrierLabel(carrier)}
      {url ? (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className={`${TEXT_LINK} min-w-0 !whitespace-normal [overflow-wrap:anywhere]`}
        >
          {tracking}
          <ExternalLink className="size-4 shrink-0" aria-hidden="true" />
          <span className="sr-only">, opens in a new tab</span>
        </a>
      ) : (
        <span className="font-subhead font-semibold [overflow-wrap:anywhere]">{tracking}</span>
      )}
    </p>
  )
}
