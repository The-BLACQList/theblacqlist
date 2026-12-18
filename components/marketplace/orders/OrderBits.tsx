// Shop round 2, 2d: small pieces shared by the orders list and the order
// detail page.

import { formatCartCents } from '@/lib/marketplace/cart/build'
import { carrierLabel, trackingUrl } from '@/lib/marketplace/fulfilment'

export function Money({ label, cents, strong }: { label: string; cents: number; strong?: boolean }) {
  const cls = strong ? 'font-subhead font-bold text-brand-black' : 'text-charcoal'
  return (
    <div className="flex justify-between gap-3">
      <dt className={cls}>{label}</dt>
      <dd className={cls}>{cents < 0 ? `−${formatCartCents(-cents)}` : formatCartCents(cents || 0)}</dd>
    </div>
  )
}

// The fee line names its base, so "8%" never reads as 8% of the line above it
// (marketplace vetting, piece 4). The rate is the order's own fee_bps.
export function feeLabel(feeBps: number, itemsCents: number, shippingCents: number): string {
  return `The BLACQList Fee: ${feeBps / 100}% of ${formatCartCents(itemsCents + shippingCents)}`
}

export const CARD_FEE_LABEL = 'Card Fee, Stripe'

export function feeHint(feeBps: number): string {
  return `The fee is ${feeBps / 100}% of items and shipping, never tax. The card fee is your share of Stripe’s fee.`
}

export function Tracking({ carrier, tracking }: { carrier: string | null; tracking: string }) {
  const url = trackingUrl(carrier, tracking)
  return (
    <p className="mt-3 font-body text-sm text-charcoal">
      {carrierLabel(carrier)} Tracking:{' '}
      {url ? (
        <a href={url} target="_blank" rel="noopener noreferrer" className="font-semibold text-amber hover:underline">
          {tracking}
        </a>
      ) : (
        <span className="font-semibold text-brand-black">{tracking}</span>
      )}
    </p>
  )
}
