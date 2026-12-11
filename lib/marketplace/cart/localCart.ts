// Ticket 225. The signed-out cart, in localStorage: variant ids, quantities
// and the Save for Later flag, nothing else (no names, prices or anything
// about the shopper). At sign-in CartNavLink sends it to /api/cart/merge and
// clears it.

import { CART_CHANGED_EVENT, LOCAL_CART_KEY, MAX_CART_LINES, MAX_LINE_QUANTITY } from './constants'
import type { StoredLine } from './types'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function clean(raw: unknown): StoredLine[] {
  if (!raw || typeof raw !== 'object' || !Array.isArray((raw as { lines?: unknown }).lines)) return []
  const seen = new Set<string>()
  const out: StoredLine[] = []
  for (const l of (raw as { lines: unknown[] }).lines) {
    if (!l || typeof l !== 'object') continue
    const { variantId, quantity, savedForLater } = l as Record<string, unknown>
    if (typeof variantId !== 'string' || !UUID.test(variantId) || seen.has(variantId)) continue
    const q = typeof quantity === 'number' && Number.isFinite(quantity) ? Math.floor(quantity) : 0
    if (q < 1) continue
    seen.add(variantId)
    out.push({ variantId, quantity: Math.min(q, MAX_LINE_QUANTITY), savedForLater: savedForLater === true })
    if (out.length >= MAX_CART_LINES) break
  }
  return out
}

export function readLocalCart(): StoredLine[] {
  if (typeof window === 'undefined') return []
  try {
    return clean(JSON.parse(window.localStorage.getItem(LOCAL_CART_KEY) ?? 'null'))
  } catch {
    return []
  }
}

export function localCartCount(lines: StoredLine[] = readLocalCart()): number {
  return lines.filter((l) => !l.savedForLater).reduce((sum, l) => sum + l.quantity, 0)
}

/** Tells the header (and any open cart) the count changed. */
export function announceCartCount(count: number): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(CART_CHANGED_EVENT, { detail: { count } }))
}

export function writeLocalCart(lines: StoredLine[]): void {
  if (typeof window === 'undefined') return
  const kept = clean({ lines })
  try {
    if (kept.length === 0) window.localStorage.removeItem(LOCAL_CART_KEY)
    else window.localStorage.setItem(LOCAL_CART_KEY, JSON.stringify({ lines: kept }))
  } catch {
    // Private mode or full storage: the cart lasts for this page only.
  }
  announceCartCount(localCartCount(kept))
}

/** Sets a line to `quantity` (the server already capped it). */
export function setLocalLine(variantId: string, quantity: number, savedForLater = false): void {
  const lines = readLocalCart()
  const line = { variantId, quantity, savedForLater }
  const at = lines.findIndex((l) => l.variantId === variantId)
  writeLocalCart(at === -1 ? [...lines, line] : lines.map((l, i) => (i === at ? line : l)))
}

export function clearLocalCart(): void {
  writeLocalCart([])
}
