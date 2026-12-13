'use client'

import Image from 'next/image'
import Link from 'next/link'
import { Minus, Package, Plus } from 'lucide-react'

import { TurnstileWidget } from '@/components/security/TurnstileWidget'
import { formatCartCents } from '@/lib/marketplace/cart/build'
import { CHECKOUT_PATH } from '@/lib/marketplace/cart/constants'
import { DIGITAL_CONSENT_TEXT } from '@/lib/marketplace/orders/constants'
import type { CartLine, CartShop, CartView } from '@/lib/marketplace/cart/types'

// Ticket 225. The /cart page as board R3-2 B draws it: shop groups on the
// left, a sticky summary on the right (a bar at the bottom on phones).
// Presentational: CartClient owns the data and passes the actions in.

export interface CartActions {
  busy: boolean
  onQuantity: (variantId: string, quantity: number) => void
  onRemove: (variantId: string) => void
  onSave: (variantId: string, savedForLater: boolean) => void
}

/** Check Out (ticket 226): the consent boxes and the call to /api/checkout. */
export interface CheckoutControls {
  signedIn: boolean
  /** Signed out shoppers may pay as guests (ORDER_LINK_SECRET is set). */
  guestCheckout: boolean
  terms: boolean
  digital: boolean
  setTerms: (v: boolean) => void
  setDigital: (v: boolean) => void
  onCheckOut: () => void
  /** True while /api/checkout runs or the browser is leaving for Stripe. */
  starting: boolean
  /** Guests only (shop sweep M6): the Turnstile check before Check Out. */
  guestCheck: GuestCheck | null
}

export interface GuestCheck {
  token: string | null
  onToken: (token: string | null) => void
  /** Bumped after each attempt: a token is single-use. */
  resetKey: number
}

// The widget renders nothing without a site key, so the check only holds the
// button when Turnstile is on for this deployment.
const GUEST_CHECK_ON = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY)
const guestCheckReady = (c: CheckoutControls) => !c.guestCheck || !GUEST_CHECK_ON || Boolean(c.guestCheck.token)

const hasDigital = (view: CartView) => view.shops.some((s) => s.lines.some((l) => l.productKind === 'digital'))
const consentReady = (view: CartView, c: CheckoutControls) => c.terms && (!hasDigital(view) || c.digital)
const canPay = (c: CheckoutControls) => c.signedIn || c.guestCheckout
const SIGN_IN_HREF = `/sign-in?next=${encodeURIComponent('/cart')}`

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber focus-visible:ring-offset-2 focus-visible:ring-offset-white'
const linkButton = `font-subhead text-xs font-semibold text-amber hover:underline disabled:opacity-50 rounded-sm ${focusRing}`

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`
}

function LineImage({ line }: { line: CartLine }) {
  return (
    <div className="relative size-20 shrink-0 overflow-hidden rounded-lg bg-pale-lavender">
      {line.image ? (
        <Image src={line.image.src} unoptimized={line.image.unoptimized} alt="" fill sizes="80px" className="object-cover" />
      ) : (
        <div className="flex h-full w-full items-center justify-center">
          <Package className="size-6 text-charcoal/30" aria-hidden="true" />
        </div>
      )}
    </div>
  )
}

function Stepper({ line, actions }: { line: CartLine; actions: CartActions }) {
  return (
    <div className="inline-flex items-center rounded-lg border border-hairline bg-white" role="group" aria-label={`Quantity for ${line.itemName}`}>
      <button
        type="button"
        className={`inline-flex size-11 items-center justify-center rounded-l-lg text-brand-black hover:bg-off-white disabled:opacity-40 ${focusRing}`}
        aria-label={`Decrease quantity of ${line.itemName}`}
        disabled={actions.busy || line.quantity <= 1}
        onClick={() => actions.onQuantity(line.variantId, line.quantity - 1)}
      >
        <Minus className="size-4" aria-hidden="true" />
      </button>
      <span className="min-w-8 text-center font-subhead text-sm font-semibold text-brand-black" aria-live="polite">
        {line.quantity}
      </span>
      <button
        type="button"
        className={`inline-flex size-11 items-center justify-center rounded-r-lg text-brand-black hover:bg-off-white disabled:opacity-40 ${focusRing}`}
        aria-label={`Increase quantity of ${line.itemName}`}
        disabled={actions.busy || line.quantity >= line.maxQuantity}
        onClick={() => actions.onQuantity(line.variantId, line.quantity + 1)}
      >
        <Plus className="size-4" aria-hidden="true" />
      </button>
    </div>
  )
}

function LineRow({ line, actions }: { line: CartLine; actions: CartActions }) {
  return (
    <li className="grid grid-cols-[80px_1fr] gap-4 py-4 sm:grid-cols-[80px_1fr_auto_auto] sm:items-center">
      <LineImage line={line} />
      <div className="min-w-0 space-y-1">
        <Link
          href={`/marketplace/products/${line.productSlug}`}
          className={`block font-subhead text-sm font-semibold text-brand-black hover:text-amber rounded-sm ${focusRing}`}
        >
          {line.productName}
        </Link>
        <p className="font-body text-xs text-charcoal-soft">
          {[line.optionsLabel, `${formatCartCents(line.unitCents)} each`].filter(Boolean).join(' · ')}
          {line.left !== null && <span className="text-amber"> · {line.left} left</span>}
        </p>
        <div className="flex gap-4 pt-1">
          <button type="button" className={linkButton} disabled={actions.busy} onClick={() => actions.onSave(line.variantId, true)}>
            Save for Later
          </button>
          <button type="button" className={linkButton} disabled={actions.busy} onClick={() => actions.onRemove(line.variantId)}>
            Remove
          </button>
        </div>
      </div>
      <div className="col-start-2 sm:col-start-auto">
        <Stepper line={line} actions={actions} />
      </div>
      <p className="col-start-2 font-subhead text-sm font-bold text-brand-black sm:col-start-auto sm:w-20 sm:text-right">
        {formatCartCents(line.lineCents)}
      </p>
    </li>
  )
}

function ShopGroup({ shop, actions }: { shop: CartShop; actions: CartActions }) {
  const shipsIn = shop.digitalOnly
    ? 'Download after you pay'
    : shop.shipsIn
      ? `${shop.shipsIn.min} to ${shop.shipsIn.max} business days`
      : 'Ask the shop'
  const shipping = shop.digitalOnly
    ? 'None'
    : shop.shippingCents === 0
      ? 'Free'
      : formatCartCents(shop.shippingCents)
  return (
    <section className="rounded-xl border border-hairline bg-white" aria-labelledby={`shop-${shop.listingId}`}>
      <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-hairline px-5 py-4">
        <div>
          <h2 id={`shop-${shop.listingId}`} className="font-headline text-lg text-brand-black">
            {shop.slug ? (
              <Link href={`/vendors/${shop.slug}`} className={`hover:text-amber rounded-sm ${focusRing}`}>
                {shop.name}
              </Link>
            ) : (
              shop.name
            )}
          </h2>
          {shop.place && <p className="font-body text-xs text-charcoal-soft">{shop.place}</p>}
        </div>
        <p className="font-subhead text-sm text-charcoal">
          Subtotal <span className="font-bold text-brand-black">{formatCartCents(shop.subtotalCents)}</span>
        </p>
      </header>
      <ul className="divide-y divide-hairline px-5">
        {shop.lines.map((line) => (
          <LineRow key={line.variantId} line={line} actions={actions} />
        ))}
      </ul>
      <dl className="grid grid-cols-1 gap-3 border-t border-hairline bg-off-white/60 px-5 py-4 sm:grid-cols-3">
        <div>
          <dt className="font-subhead text-xs font-semibold uppercase tracking-wide text-charcoal-soft">
            {shop.digitalOnly ? 'Delivery' : 'Ships In'}
          </dt>
          <dd className="font-body text-sm text-brand-black">{shipsIn}</dd>
        </div>
        <div>
          <dt className="font-subhead text-xs font-semibold uppercase tracking-wide text-charcoal-soft">Shipping</dt>
          <dd className="font-body text-sm text-brand-black">
            {shipping}
            {!shop.freeApplied && shop.freeOverCents !== null && (
              <span className="block text-xs text-charcoal-soft">Free over {formatCartCents(shop.freeOverCents)}</span>
            )}
          </dd>
        </div>
        <div>
          <dt className="font-subhead text-xs font-semibold uppercase tracking-wide text-charcoal-soft">Returns</dt>
          <dd className="font-body text-sm text-brand-black">{shop.returnsLabel ?? 'Ask the shop'}</dd>
        </div>
      </dl>
    </section>
  )
}

function SavedSection({ lines, actions }: { lines: CartLine[]; actions: CartActions }) {
  if (lines.length === 0) return null
  return (
    <section className="rounded-xl border border-hairline bg-white" aria-labelledby="saved-heading">
      <h2 id="saved-heading" className="border-b border-hairline px-5 py-4 font-headline text-lg text-brand-black">
        Saved for Later <span className="font-subhead text-sm text-charcoal-soft">· {lines.length}</span>
      </h2>
      <ul className="divide-y divide-hairline px-5">
        {lines.map((line) => (
          <li key={line.variantId} className="grid grid-cols-[80px_1fr] gap-4 py-4">
            <LineImage line={line} />
            <div className="min-w-0 space-y-1">
              <Link
                href={`/marketplace/products/${line.productSlug}`}
                className={`block font-subhead text-sm font-semibold text-brand-black hover:text-amber rounded-sm ${focusRing}`}
              >
                {line.productName}
              </Link>
              <p className="font-body text-xs text-charcoal-soft">
                {line.available
                  ? [line.optionsLabel, formatCartCents(line.unitCents)].filter(Boolean).join(' · ')
                  : 'Not available right now'}
              </p>
              <div className="flex gap-4 pt-1">
                {line.available && (
                  <button type="button" className={linkButton} disabled={actions.busy} onClick={() => actions.onSave(line.variantId, false)}>
                    Move to Cart
                  </button>
                )}
                <button type="button" className={linkButton} disabled={actions.busy} onClick={() => actions.onRemove(line.variantId)}>
                  Remove
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function CheckOutButton({
  view,
  checkout,
  busy,
  compact = false,
}: {
  view: CartView
  checkout: CheckoutControls
  busy: boolean
  compact?: boolean
}) {
  const total = view.totalCents
  const label = compact ? `Check Out · ${formatCartCents(total)}` : 'Check Out'
  const cls = `inline-flex h-12 w-full items-center justify-center rounded-lg bg-brand-black font-subhead text-sm font-bold text-gold ${focusRing}`
  if (!CHECKOUT_PATH) {
    return (
      <button type="button" disabled aria-describedby="checkout-soon" className={`${cls} cursor-not-allowed opacity-60`}>
        {label}
      </button>
    )
  }
  if (!canPay(checkout)) {
    return (
      <Link href={SIGN_IN_HREF} className={`${cls} hover:bg-brand-black/90`}>
        Sign In to Check Out
      </Link>
    )
  }
  // The Pay step stays off until the boxes are ticked (digital-products-policy §5).
  const ready = consentReady(view, checkout) && guestCheckReady(checkout)
  const off = !ready || busy || checkout.starting
  return (
    <button
      type="button"
      disabled={off}
      onClick={checkout.onCheckOut}
      aria-describedby={ready ? undefined : 'checkout-consent'}
      className={`${cls} ${off ? 'cursor-not-allowed opacity-60' : 'hover:bg-brand-black/90'}`}
    >
      {checkout.starting ? 'Opening Secure Checkout…' : label}
    </button>
  )
}

function Consent({ view, checkout }: { view: CartView; checkout: CheckoutControls }) {
  if (!CHECKOUT_PATH || !canPay(checkout)) return null
  const box = 'mt-0.5 size-4 shrink-0 rounded border-hairline accent-brand-black'
  return (
    <fieldset id="checkout-consent" className="space-y-3 font-body text-sm text-charcoal">
      <legend className="sr-only">Before You Pay</legend>
      <label className="flex gap-3">
        <input
          type="checkbox"
          className={box}
          checked={checkout.terms}
          onChange={(e) => checkout.setTerms(e.target.checked)}
          disabled={checkout.starting}
        />
        <span>
          I agree to The BLACQList{' '}
          <Link href="/terms" target="_blank" className="font-semibold text-amber hover:underline">
            Terms of Service
          </Link>
          .
        </span>
      </label>
      {hasDigital(view) && (
        <label className="flex gap-3">
          <input
            type="checkbox"
            className={box}
            checked={checkout.digital}
            onChange={(e) => checkout.setDigital(e.target.checked)}
            disabled={checkout.starting}
          />
          <span>{DIGITAL_CONSENT_TEXT}</span>
        </label>
      )}
    </fieldset>
  )
}

function Summary({ view, checkout, busy }: { view: CartView; checkout: CheckoutControls; busy: boolean }) {
  const shipping = view.shops.filter((s) => !s.digitalOnly)
  return (
    <section aria-labelledby="summary-heading" className="space-y-4 rounded-xl border border-hairline bg-white p-5">
      <h2 id="summary-heading" className="font-headline text-lg text-brand-black">
        Summary
      </h2>
      <dl className="space-y-3 font-body text-sm">
        <div className="flex justify-between">
          <dt className="text-charcoal">Items · {view.itemCount}</dt>
          <dd className="font-semibold text-brand-black">{formatCartCents(view.subtotalCents)}</dd>
        </div>
        <div>
          <div className="flex justify-between">
            <dt className="text-charcoal">Shipping</dt>
            <dd className="font-semibold text-brand-black">
              {view.shippingCents === 0 ? 'Free' : formatCartCents(view.shippingCents)}
            </dd>
          </div>
          {shipping.length > 1 && (
            <ul className="mt-1 space-y-0.5 text-xs text-charcoal-soft">
              {shipping.map((s) => (
                <li key={s.listingId} className="flex justify-between gap-3">
                  <span className="truncate">{s.name}</span>
                  <span>{s.shippingCents === 0 ? 'Free' : formatCartCents(s.shippingCents)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex justify-between">
          <dt className="text-charcoal">Tax</dt>
          <dd className="text-charcoal-soft">Calculated at Checkout</dd>
        </div>
        <div className="flex justify-between border-t border-hairline pt-3">
          <dt className="font-subhead font-bold text-brand-black">Total Before Tax</dt>
          <dd className="font-subhead text-base font-bold text-brand-black">{formatCartCents(view.totalCents)}</dd>
        </div>
      </dl>
      <Consent view={view} checkout={checkout} />
      {CHECKOUT_PATH && checkout.guestCheck && (
        <TurnstileWidget
          onToken={checkout.guestCheck.onToken}
          resetKey={checkout.guestCheck.resetKey}
          className="flex justify-center"
        />
      )}
      <CheckOutButton view={view} checkout={checkout} busy={busy} />
      {CHECKOUT_PATH && !checkout.signedIn && checkout.guestCheckout && (
        <p className="font-body text-xs text-charcoal-soft" data-testid="guest-checkout-note">
          No Account Needed. Have One?{' '}
          <Link href={SIGN_IN_HREF} className="font-semibold text-amber hover:underline">
            Sign In
          </Link>
        </p>
      )}
      {!CHECKOUT_PATH && (
        <p id="checkout-soon" className="font-body text-xs text-charcoal-soft">
          Checkout opens soon. Your cart is saved until then.
        </p>
      )}
      {shipping.length > 1 && (
        <p className="font-body text-xs text-charcoal-soft">
          You pay once on The BLACQList. Each shop ships its own part, so you may get {shipping.length} parcels.
        </p>
      )}
      <p className="font-body text-xs text-charcoal-soft">Tax is final on the payment page, once we have your address.</p>
    </section>
  )
}

export function EmptyCart() {
  return (
    <section className="rounded-xl border border-hairline bg-white px-6 py-12 text-center">
      <Package className="mx-auto size-10 text-charcoal/30" aria-hidden="true" />
      <h2 className="mt-3 font-headline text-xl text-brand-black">Your Cart Is Empty</h2>
      <p className="mt-1 font-body text-sm text-charcoal-soft">Find something you love in the Shop.</p>
      <Link
        href="/marketplace"
        className={`mt-5 inline-flex h-11 items-center justify-center rounded-lg bg-brand-black px-6 font-subhead text-sm font-bold text-gold hover:bg-brand-black/90 ${focusRing}`}
      >
        Browse Shop
      </Link>
    </section>
  )
}

export function CartBoard({
  view,
  notices,
  actions,
  checkout,
}: {
  view: CartView
  notices: string[]
  actions: CartActions
  checkout: CheckoutControls
}) {
  const empty = view.shops.length === 0
  return (
    <>
      <div className="mb-6">
        <h1 className="font-headline text-3xl text-brand-black">Your Cart</h1>
        {!empty && (
          <p className="mt-1 font-body text-sm text-charcoal-soft">
            {plural(view.itemCount, 'item', 'items')} from {plural(view.shops.length, 'shop', 'shops')}
          </p>
        )}
      </div>

      {notices.length > 0 && (
        <div role="status" className="mb-6 rounded-xl border border-amber/40 bg-amber/10 px-5 py-4">
          <ul className="space-y-1 font-body text-sm text-brand-black">
            {notices.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </div>
      )}

      <div className={empty ? 'space-y-6' : 'grid grid-cols-1 gap-6 pb-24 lg:grid-cols-[1fr_360px] lg:pb-0'}>
        <div className="space-y-6">
          {empty ? <EmptyCart /> : view.shops.map((shop) => <ShopGroup key={shop.listingId} shop={shop} actions={actions} />)}
          <SavedSection lines={view.saved} actions={actions} />
        </div>
        {!empty && (
          <div className="lg:sticky lg:top-6 lg:self-start">
            <Summary view={view} checkout={checkout} busy={actions.busy} />
          </div>
        )}
      </div>

      {!empty && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-hairline bg-white px-4 py-3 lg:hidden">
          {CHECKOUT_PATH && canPay(checkout) && !consentReady(view, checkout) && (
            <a href="#checkout-consent" className="mb-2 block text-center font-body text-xs text-charcoal-soft underline">
              Tick the Boxes in Your Summary to Check Out
            </a>
          )}
          <CheckOutButton view={view} checkout={checkout} busy={actions.busy} compact />
        </div>
      )}
    </>
  )
}
