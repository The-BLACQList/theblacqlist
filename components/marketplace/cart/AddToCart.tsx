'use client'

import { useId, useState } from 'react'
import Link from 'next/link'
import { Minus, Plus } from 'lucide-react'

import { formatCartCents } from '@/lib/marketplace/cart/build'
import { CART_PATH } from '@/lib/marketplace/cart/constants'
import { announceCartCount, readLocalCart, setLocalLine } from '@/lib/marketplace/cart/localCart'

// Ticket 225. A plain Add to Cart for the product page: pick an option,
// pick a quantity, add. Ticket 217's buy box replaces this look; it keeps
// the same call (POST /api/cart/items).

export interface AddToCartOption {
  variantId: string
  label: string | null
  priceCents: number
  /** Stock, capped at 20. */
  max: number
}

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber focus-visible:ring-offset-2 focus-visible:ring-offset-white'

export function AddToCart({ options, signedIn }: { options: AddToCartOption[]; signedIn: boolean }) {
  const selectId = useId()
  const [variantId, setVariantId] = useState(options[0]?.variantId ?? '')
  const [quantity, setQuantity] = useState(1)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)

  const option = options.find((o) => o.variantId === variantId)
  if (!option) return null

  async function add() {
    if (!option) return
    setBusy(true)
    setMessage(null)
    const local = signedIn ? [] : readLocalCart()
    const current = local.find((l) => l.variantId === option.variantId)?.quantity ?? 0
    try {
      const res = await fetch('/api/cart/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          signedIn
            ? { variantId: option.variantId, quantity }
            : { variantId: option.variantId, quantity, current, lineCount: local.length }
        ),
      })
      const json = (await res.json().catch(() => null)) as {
        data?: { quantity: number; lowered: boolean; count: number | null }
        error?: string
      } | null
      if (!res.ok || !json?.data) {
        setMessage({ kind: 'error', text: json?.error ?? 'Something went wrong. Please try again.' })
        return
      }
      if (signedIn) announceCartCount(json.data.count ?? 0)
      else setLocalLine(option.variantId, json.data.quantity)
      setMessage({
        kind: 'ok',
        text: json.data.lowered
          ? `Added what is left. You have ${json.data.quantity} in your cart.`
          : 'Added to your cart.',
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-charcoal/10 bg-white p-5" data-testid="add-to-cart">
      {options.length > 1 && (
        <div className="space-y-1">
          <label htmlFor={selectId} className="font-subhead text-xs font-semibold uppercase tracking-wide text-charcoal-soft">
            Option
          </label>
          <select
            id={selectId}
            value={variantId}
            onChange={(e) => {
              setVariantId(e.target.value)
              setQuantity(1)
              setMessage(null)
            }}
            className={`block h-11 w-full rounded-lg border border-hairline bg-white px-3 font-body text-sm text-brand-black ${focusRing}`}
          >
            {options.map((o) => (
              <option key={o.variantId} value={o.variantId}>
                {(o.label ?? 'Standard') + ' · ' + formatCartCents(o.priceCents)}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="flex items-center gap-3">
        <div className="inline-flex items-center rounded-lg border border-hairline" role="group" aria-label="Quantity">
          <button
            type="button"
            aria-label="Decrease quantity"
            disabled={busy || quantity <= 1}
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            className={`inline-flex size-11 items-center justify-center rounded-l-lg text-brand-black hover:bg-off-white disabled:opacity-40 ${focusRing}`}
          >
            <Minus className="size-4" aria-hidden="true" />
          </button>
          <span className="min-w-8 text-center font-subhead text-sm font-semibold text-brand-black" aria-live="polite">
            {quantity}
          </span>
          <button
            type="button"
            aria-label="Increase quantity"
            disabled={busy || quantity >= option.max}
            onClick={() => setQuantity((q) => Math.min(option.max, q + 1))}
            className={`inline-flex size-11 items-center justify-center rounded-r-lg text-brand-black hover:bg-off-white disabled:opacity-40 ${focusRing}`}
          >
            <Plus className="size-4" aria-hidden="true" />
          </button>
        </div>
        <button
          type="button"
          onClick={add}
          disabled={busy}
          className={`inline-flex h-11 flex-1 items-center justify-center rounded-lg bg-brand-black px-5 font-subhead text-sm font-bold text-gold hover:bg-brand-black/90 disabled:opacity-60 ${focusRing}`}
        >
          {busy ? 'Adding…' : 'Add to Cart'}
        </button>
      </div>

      {message && (
        <p
          role={message.kind === 'error' ? 'alert' : 'status'}
          className={`font-body text-sm ${message.kind === 'error' ? 'text-red-700' : 'text-brand-black'}`}
        >
          {message.text}{' '}
          {message.kind === 'ok' && (
            <Link href={CART_PATH} className={`font-semibold text-amber hover:underline rounded-sm ${focusRing}`}>
              View Cart
            </Link>
          )}
        </p>
      )}
    </div>
  )
}
