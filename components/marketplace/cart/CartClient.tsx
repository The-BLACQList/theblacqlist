'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

import { CART_CHANGED_EVENT, CHECKOUT_PATH } from '@/lib/marketplace/cart/constants'
import { announceCartCount, readLocalCart, writeLocalCart } from '@/lib/marketplace/cart/localCart'
import type { CartView, StoredLine } from '@/lib/marketplace/cart/types'

import { CartBoard, type CartActions, type CheckoutControls } from './CartBoard'

// Ticket 225. The /cart page's data. Signed in, the server renders the cart
// and changes go through /api/cart/items. Signed out, the cart is in
// localStorage and /api/cart/quote prices it after each change.
// Ticket 226: Check Out posts the lines the shopper sees to /api/checkout
// and sends the browser to Stripe's hosted page. A 409 shows the fresh cart.
// Signed out, that is a guest checkout when the page says it is open.
// Shop sweep M6: a guest passes the Turnstile check first. A token is
// single-use, so each settled attempt resets the widget for the next one.

const EMPTY: CartView = {
  shops: [],
  saved: [],
  notices: [],
  itemCount: 0,
  subtotalCents: 0,
  shippingCents: 0,
  totalCents: 0,
}

async function call<T>(url: string, method: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const json = (await res.json().catch(() => null)) as { data?: T; error?: string } | null
  if (!res.ok || !json?.data) throw new Error(json?.error ?? 'Something went wrong. Please try again.')
  return json.data
}

export function CartClient({
  signedIn,
  guestCheckout = false,
  initialView,
}: {
  signedIn: boolean
  /** Signed out, Check Out works as a guest (guest checkout is open). */
  guestCheckout?: boolean
  initialView: CartView | null
}) {
  const [view, setView] = useState<CartView | null>(initialView)
  const [notices, setNotices] = useState<string[]>(initialView?.notices ?? [])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const viewRef = useRef(initialView)
  const [terms, setTerms] = useState(false)
  const [digital, setDigital] = useState(false)
  const [starting, setStarting] = useState(false)
  const [guestToken, setGuestToken] = useState<string | null>(null)
  const [guestResetKey, setGuestResetKey] = useState(0)
  const isGuest = !signedIn && guestCheckout

  const show = useCallback((next: CartView) => {
    viewRef.current = next
    setView(next)
    if (next.notices.length) setNotices((prev) => [...prev, ...next.notices])
  }, [])

  const quote = useCallback(
    async (lines: StoredLine[]) => {
      if (lines.length === 0) {
        writeLocalCart([])
        show(EMPTY)
        return
      }
      const data = await call<{ view: CartView; lines: StoredLine[] }>('/api/cart/quote', 'POST', { lines })
      writeLocalCart(data.lines)
      show(data.view)
    },
    [show]
  )

  // Signed out: price the browser's cart on arrival. Signed in: the count
  // changed somewhere else (the header's sign-in merge), so read it again.
  useEffect(() => {
    if (!signedIn) {
      Promise.resolve(readLocalCart())
        .then((lines) => quote(lines))
        .catch((e: Error) => {
          setError(e.message)
          setView(EMPTY)
        })
      return
    }
    announceCartCount(initialView?.itemCount ?? 0)
    const onChange = (e: Event) => {
      const count = (e as CustomEvent<{ count?: number }>).detail?.count
      if (count === viewRef.current?.itemCount) return
      call<{ view: CartView }>('/api/cart', 'GET')
        .then((d) => show(d.view))
        .catch(() => {})
    }
    window.addEventListener(CART_CHANGED_EVENT, onChange)
    return () => window.removeEventListener(CART_CHANGED_EVENT, onChange)
  }, [signedIn, initialView, quote, show])

  const run = useCallback(
    async (signedInCall: () => Promise<{ view: CartView }>, localChange: (lines: StoredLine[]) => StoredLine[]) => {
      setBusy(true)
      setError(null)
      try {
        if (signedIn) {
          const { view: next } = await signedInCall()
          show(next)
          announceCartCount(next.itemCount)
        } else {
          await quote(localChange(readLocalCart()))
        }
      } catch (e) {
        setError((e as Error).message)
      } finally {
        setBusy(false)
      }
    },
    [signedIn, quote, show]
  )

  const actions: CartActions = {
    busy,
    onQuantity: (variantId, quantity) =>
      run(
        () => call('/api/cart/items', 'PATCH', { variantId, quantity }),
        (lines) => lines.map((l) => (l.variantId === variantId ? { ...l, quantity } : l))
      ),
    onRemove: (variantId) =>
      run(
        () => call('/api/cart/items', 'DELETE', { variantId }),
        (lines) => lines.filter((l) => l.variantId !== variantId)
      ),
    onSave: (variantId, savedForLater) =>
      run(
        () => call('/api/cart/items', 'PATCH', { variantId, savedForLater }),
        (lines) => lines.map((l) => (l.variantId === variantId ? { ...l, savedForLater } : l))
      ),
  }

  const onCheckOut = useCallback(async () => {
    const current = viewRef.current
    if (!CHECKOUT_PATH || !current || starting) return
    setStarting(true)
    setError(null)
    try {
      const res = await fetch(CHECKOUT_PATH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lines: current.shops.flatMap((s) => s.lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity }))),
          totalCents: current.totalCents,
          consentTerms: terms,
          consentDigital: digital,
          ...(isGuest && guestToken ? { turnstileToken: guestToken } : {}),
        }),
      })
      const json = (await res.json().catch(() => null)) as {
        data?: { url?: string; view?: CartView }
        error?: string
      } | null
      if (res.ok && json?.data?.url) {
        // Stripe's hosted page. Leave `starting` on so the button stays off.
        window.location.assign(json.data.url)
        return
      }
      if (res.status === 409 && json?.data?.view) {
        show(json.data.view)
        announceCartCount(json.data.view.itemCount)
        // A guest's cart is in this browser: keep it in step with the fresh one.
        if (!signedIn) await quote(readLocalCart()).catch(() => undefined)
      }
      setError(json?.error ?? 'We could not start checkout. Please try again.')
      setStarting(false)
      resetGuestCheck()
    } catch {
      setError('We could not start checkout. Please try again.')
      setStarting(false)
      resetGuestCheck()
    }

    function resetGuestCheck() {
      if (!isGuest) return
      setGuestToken(null)
      setGuestResetKey((k) => k + 1)
    }
  }, [digital, guestToken, isGuest, quote, show, signedIn, starting, terms])

  // Back from Stripe with the browser's Back button: the page comes out of
  // the back-forward cache with the button still saying it is opening.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) setStarting(false)
    }
    window.addEventListener('pageshow', onShow)
    return () => window.removeEventListener('pageshow', onShow)
  }, [])

  const checkout: CheckoutControls = {
    signedIn,
    guestCheckout,
    terms,
    digital,
    setTerms,
    setDigital,
    onCheckOut,
    starting,
    guestCheck: isGuest ? { token: guestToken, onToken: setGuestToken, resetKey: guestResetKey } : null,
  }

  if (!view) {
    return (
      <p className="font-body text-sm text-charcoal-soft" role="status">
        Loading Your Cart…
      </p>
    )
  }

  return (
    <>
      {error && (
        <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 font-body text-sm text-red-800">
          {error}
        </p>
      )}
      <CartBoard view={view} notices={notices} actions={actions} checkout={checkout} />
    </>
  )
}
