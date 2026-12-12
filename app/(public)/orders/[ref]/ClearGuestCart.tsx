'use client'

import { useEffect } from 'react'

import { readLocalCart, writeLocalCart } from '@/lib/marketplace/cart/localCart'

// Guest checkout: a signed-out cart lives in this browser, so the server
// can't empty it after payment the way clearOrderedLines does for a
// signed-in cart. On the first visit back from Stripe, keep only the lines
// saved for later.

export function ClearGuestCart() {
  useEffect(() => {
    const lines = readLocalCart()
    const kept = lines.filter((l) => l.savedForLater)
    if (kept.length !== lines.length) writeLocalCart(kept)
  }, [])
  return null
}
