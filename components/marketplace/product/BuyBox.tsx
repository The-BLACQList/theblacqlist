'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useId, useState } from 'react'
import { Download, Minus, Plus, Store, Truck, Undo2 } from 'lucide-react'

import { CART_PATH, LOW_STOCK_SHOWN_AT, MAX_LINE_QUANTITY } from '@/lib/marketplace/cart/constants'
import { announceCartCount, readLocalCart, setLocalLine } from '@/lib/marketplace/cart/localCart'
import {
  digitalLine,
  findVariant,
  firstSelection,
  fromPrice,
  leftLine,
  pick,
  pickerGroups,
  quantityCap,
  returnsLine,
  shippingPriceLine,
  shipsInLine,
  type BuyVariant,
  type Selection,
} from '@/lib/marketplace/productPageShared'
import { sellerPrice } from '@/lib/marketplace/shopItem'

import { BUY_COPY } from './copy'

// Ticket 217 (R3-1, amended 2026-11-13): the buy box for a seller item. Price,
// a picker per option with sold-out values greyed and labelled, a quantity
// stepper capped at stock and at 20, Add to Cart (the 225 call) and Buy Now.
// Buy Now adds, then opens the cart: checkout starts there, after the
// shopper's consent ticks (226), so the box never skips them.

export interface BuyBoxProps {
  variants: BuyVariant[]
  optionNames: { option1: string | null; option2: string | null }
  shopName: string
  productKind: 'physical' | 'digital'
  delivery: string
  shipping: { base_cents: number; free_over_cents: number | null; processing_days_min: number; processing_days_max: number } | null
  returnPolicy: string | null
  returnNote: string | null
  formats: string[]
  signedIn: boolean
  /**
   * Track 3c: "Ships by Fri, Dec 18", worked out on the server from the
   * longest processing time so the date matches between server and browser.
   */
  shipsBy?: string | null
}

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber focus-visible:ring-offset-2 focus-visible:ring-offset-white'

type Message = { kind: 'ok' | 'error'; text: string } | null

export function BuyBox(props: BuyBoxProps) {
  const { variants, optionNames, shopName, productKind, delivery, shipping, signedIn } = props
  const router = useRouter()
  const headingId = useId()
  const [sel, setSel] = useState<Selection>(() => firstSelection(variants))
  const [quantity, setQuantity] = useState(1)
  const [busy, setBusy] = useState<'add' | 'buy' | null>(null)
  const [message, setMessage] = useState<Message>(null)

  const variant = findVariant(variants, sel)
  const buyable = !!variant && variant.available !== 0
  const cap = variant ? quantityCap(variant, MAX_LINE_QUANTITY) : 0
  const qty = Math.max(1, Math.min(quantity, cap || 1))
  const left = variant ? leftLine(variant, qty, LOW_STOCK_SHOWN_AT) : null
  const groups = pickerGroups(variants, optionNames, sel)
  const price = variant ? sellerPrice(variant.priceCents) : fromPrice(variants)

  const digital = productKind === 'digital'
  const ships = !digital && (delivery === 'shipping' || delivery === 'both')
  const pickup = !digital && (delivery === 'pickup' || delivery === 'both')
  const returns = returnsLine(props.returnPolicy)

  const choose = (group: 0 | 1, value: string) => {
    setSel((s) => pick(variants, s, group, value))
    setQuantity(1)
    setMessage(null)
  }

  async function add(): Promise<boolean> {
    if (!variant || !buyable) return false
    const local = signedIn ? [] : readLocalCart()
    const current = local.find((l) => l.variantId === variant.id)?.quantity ?? 0
    try {
      const res = await fetch('/api/cart/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          signedIn
            ? { variantId: variant.id, quantity: qty }
            : { variantId: variant.id, quantity: qty, current, lineCount: local.length }
        ),
      })
      const json = (await res.json().catch(() => null)) as {
        data?: { quantity: number; lowered: boolean; count: number | null }
        error?: string
      } | null
      if (!res.ok || !json?.data) {
        setMessage({ kind: 'error', text: json?.error ?? BUY_COPY.failed })
        return false
      }
      if (signedIn) announceCartCount(json.data.count ?? 0)
      else setLocalLine(variant.id, json.data.quantity)
      setMessage({ kind: 'ok', text: json.data.lowered ? BUY_COPY.lowered(json.data.quantity) : BUY_COPY.addedToCart })
      return true
    } catch {
      setMessage({ kind: 'error', text: BUY_COPY.failed })
      return false
    }
  }

  const onAdd = async () => {
    setBusy('add')
    setMessage(null)
    try {
      await add()
    } finally {
      setBusy(null)
    }
  }

  const onBuyNow = async () => {
    setBusy('buy')
    setMessage(null)
    const ok = await add()
    if (ok) {
      router.push(CART_PATH)
      return
    }
    setBusy(null)
  }

  return (
    <section
      id="buy-box"
      aria-labelledby={headingId}
      data-testid="buy-box"
      className="scroll-mt-24 space-y-4 rounded-2xl bg-white p-5 ring-1 ring-charcoal/10"
    >
      <h2 id={headingId} className="sr-only">
        {BUY_COPY.heading}
      </h2>
      {price && (
        <p className="font-subhead text-2xl font-bold tabular-nums text-brand-black" data-testid="buy-price">
          {price}
        </p>
      )}

      {groups.map((g, gi) => (
        <fieldset key={g.name + gi} className="space-y-2">
          <legend className="font-subhead text-xs font-semibold uppercase tracking-wide text-charcoal-soft">{g.name}</legend>
          <div className="flex flex-wrap gap-2">
            {g.values.map((v) => {
              const on = (gi === 0 ? sel.option1 : sel.option2) === v.value
              return (
                <button
                  key={v.value}
                  type="button"
                  aria-pressed={on}
                  disabled={v.soldOut}
                  onClick={() => choose(gi as 0 | 1, v.value)}
                  data-sold-out={v.soldOut || undefined}
                  className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 font-body text-sm ${
                    on ? 'bg-brand-black text-white' : 'bg-white text-brand-black ring-1 ring-charcoal/20 hover:ring-charcoal/40'
                  } disabled:cursor-not-allowed disabled:bg-[#f5f5f7] disabled:text-charcoal-faint disabled:ring-0 ${focusRing}`}
                >
                  {v.value}
                  {v.soldOut && <span className="text-xs">· {BUY_COPY.soldOut}</span>}
                </button>
              )
            })}
          </div>
        </fieldset>
      ))}

      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex items-center rounded-lg ring-1 ring-charcoal/20" role="group" aria-label={BUY_COPY.quantity}>
          <button
            type="button"
            aria-label={BUY_COPY.less}
            disabled={!!busy || qty <= 1}
            onClick={() => setQuantity(Math.max(1, qty - 1))}
            className={`inline-flex size-11 items-center justify-center rounded-l-lg text-brand-black hover:bg-off-white disabled:opacity-40 ${focusRing}`}
          >
            <Minus className="size-4" aria-hidden="true" />
          </button>
          <span className="min-w-8 text-center font-subhead text-sm font-semibold tabular-nums text-brand-black" aria-live="polite">
            {qty}
          </span>
          <button
            type="button"
            aria-label={BUY_COPY.more}
            disabled={!!busy || qty >= cap}
            onClick={() => setQuantity(Math.min(cap, qty + 1))}
            className={`inline-flex size-11 items-center justify-center rounded-r-lg text-brand-black hover:bg-off-white disabled:opacity-40 ${focusRing}`}
          >
            <Plus className="size-4" aria-hidden="true" />
          </button>
        </div>
        {left && (
          <p className="font-body text-sm font-semibold text-amber" data-testid="buy-left">
            {left}
          </p>
        )}
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <button
          type="button"
          onClick={onAdd}
          disabled={!buyable || !!busy}
          className={`inline-flex min-h-[48px] items-center justify-center rounded-full bg-brand-black px-5 font-subhead text-sm font-bold text-gold hover:bg-brand-black/90 disabled:opacity-60 ${focusRing}`}
        >
          {busy === 'add' ? BUY_COPY.adding : BUY_COPY.add}
        </button>
        <button
          type="button"
          onClick={onBuyNow}
          disabled={!buyable || !!busy}
          className={`inline-flex min-h-[48px] items-center justify-center rounded-full bg-white px-5 font-subhead text-sm font-bold text-brand-black ring-1 ring-brand-black hover:bg-off-white disabled:opacity-60 ${focusRing}`}
        >
          {busy === 'buy' ? BUY_COPY.adding : BUY_COPY.buyNow}
        </button>
      </div>

      {message && (
        <p
          role={message.kind === 'error' ? 'alert' : 'status'}
          data-testid="buy-message"
          className={`font-body text-sm ${message.kind === 'error' ? 'text-red-700' : 'text-brand-black'}`}
        >
          {message.text}{' '}
          {message.kind === 'ok' && (
            <Link href={CART_PATH} className={`rounded-sm font-semibold text-amber hover:underline ${focusRing}`}>
              {BUY_COPY.viewCart}
            </Link>
          )}
        </p>
      )}

      <ul className="space-y-2 border-t border-charcoal/10 pt-4 font-body text-sm text-charcoal" data-testid="buy-lines">
        <li className="flex items-start gap-2">
          <Store className="mt-0.5 size-4 shrink-0 text-charcoal-soft" aria-hidden="true" />
          {digital || !ships ? BUY_COPY.soldBy(shopName) : BUY_COPY.soldShipped(shopName)}
        </li>
        {digital && (
          <li className="flex items-start gap-2">
            <Download className="mt-0.5 size-4 shrink-0 text-charcoal-soft" aria-hidden="true" />
            {digitalLine(props.formats)}
          </li>
        )}
        {ships && shipping && (
          <li className="flex items-start gap-2">
            <Truck className="mt-0.5 size-4 shrink-0 text-charcoal-soft" aria-hidden="true" />
            <span>
              {props.shipsBy ? (
                <strong className="font-semibold text-brand-black" data-testid="ships-by">
                  {props.shipsBy}
                </strong>
              ) : (
                shipsInLine(shipping.processing_days_min, shipping.processing_days_max)
              )}
              <br />
              <span className="tabular-nums">{shippingPriceLine(shipping)}</span>
            </span>
          </li>
        )}
        {pickup && (
          <li className="flex items-start gap-2">
            <Store className="mt-0.5 size-4 shrink-0 text-charcoal-soft" aria-hidden="true" />
            {BUY_COPY.pickupAt(shopName)}
          </li>
        )}
        {returns && (
          <li className="flex items-start gap-2">
            <Undo2 className="mt-0.5 size-4 shrink-0 text-charcoal-soft" aria-hidden="true" />
            <span>
              {returns}
              {props.returnNote && <span className="block text-xs text-charcoal-soft">{props.returnNote}</span>}
            </span>
          </li>
        )}
      </ul>
    </section>
  )
}
