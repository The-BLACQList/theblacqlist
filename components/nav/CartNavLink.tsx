'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { ShoppingBag } from 'lucide-react'

import { CART_CHANGED_EVENT, CART_PATH } from '@/lib/marketplace/cart/constants'
import { announceCartCount, clearLocalCart, localCartCount, readLocalCart } from '@/lib/marketplace/cart/localCart'

// The header renders this twice (desktop and phone rows); one merge a page.
let mergeStarted = false

// Signed out, the count is the browser cart's: this page's changes announce
// CART_CHANGED_EVENT, other tabs' come as storage events.
function subscribeLocal(onChange: () => void): () => void {
  window.addEventListener(CART_CHANGED_EVENT, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(CART_CHANGED_EVENT, onChange)
    window.removeEventListener('storage', onChange)
  }
}

/**
 * Ticket 225. The header cart with its count, shown only while the Shop is
 * selling (PublicHeader decides). Signed in, the count comes from the
 * server; signed out, from localStorage. Signed in with a signed-out cart
 * still in the browser (just signed in), it merges that cart in once and
 * clears the browser copy.
 */
export function CartNavLink({ signedIn, initialCount }: { signedIn: boolean; initialCount: number }) {
  const [serverCount, setServerCount] = useState(initialCount)
  const localCount = useSyncExternalStore(subscribeLocal, () => localCartCount(), () => 0)
  const count = signedIn ? serverCount : localCount

  useEffect(() => {
    if (!signedIn) return
    const onChange = (e: Event) => {
      const next = (e as CustomEvent<{ count?: number }>).detail?.count
      if (typeof next === 'number') setServerCount(next)
    }
    window.addEventListener(CART_CHANGED_EVENT, onChange)

    const local = readLocalCart()
    if (local.length > 0 && !mergeStarted) {
      mergeStarted = true
      fetch('/api/cart/merge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lines: local }),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((json: { data?: { view?: { itemCount: number } } } | null) => {
          const merged = json?.data?.view?.itemCount
          if (typeof merged !== 'number') return
          clearLocalCart()
          announceCartCount(merged)
        })
        .catch(() => {
          // Kept in the browser; the next page tries again.
        })
        .finally(() => {
          mergeStarted = false
        })
    }

    return () => window.removeEventListener(CART_CHANGED_EVENT, onChange)
  }, [signedIn])

  const label = count > 0 ? `Cart, ${count} ${count === 1 ? 'item' : 'items'}` : 'Cart'
  return (
    <Link
      href={CART_PATH}
      aria-label={label}
      title="Cart"
      data-testid="cart-nav-link"
      className="relative inline-flex items-center justify-center size-9 rounded-md text-cream hover:text-gold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold focus-visible:ring-offset-2 focus-visible:ring-offset-deep-bg"
    >
      <ShoppingBag className="h-5 w-5" aria-hidden="true" />
      {count > 0 && (
        <span
          aria-hidden="true"
          className="absolute -top-0.5 -right-0.5 inline-flex min-w-4 h-4 items-center justify-center rounded-full bg-amber-gold px-1 font-subhead text-[10px] font-bold leading-none text-brand-black"
        >
          {count > 99 ? '99+' : count}
        </span>
      )}
    </Link>
  )
}
