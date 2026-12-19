// Add one of a variant to the cart, the way the product page's Buy Box does:
// through /api/cart/items, then the header count (signed in) or the device
// cart (signed out). Shop My List (218) and Find It Near You (405) share it.
// Browser only.

import { announceCartCount, readLocalCart, setLocalLine } from './localCart'

export type AddVariantResult = { ok: true; lowered: boolean; quantity: number } | { ok: false; message: string }

export async function addVariant(variantId: string, signedIn: boolean, failed: string): Promise<AddVariantResult> {
  const local = signedIn ? [] : readLocalCart()
  const current = local.find((l) => l.variantId === variantId)?.quantity ?? 0
  try {
    const res = await fetch('/api/cart/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(
        signedIn ? { variantId, quantity: 1 } : { variantId, quantity: 1, current, lineCount: local.length }
      ),
    })
    const json = (await res.json().catch(() => null)) as {
      data?: { quantity: number; lowered: boolean; count: number | null }
      error?: string
    } | null
    if (!res.ok || !json?.data) return { ok: false, message: json?.error ?? failed }
    if (signedIn) announceCartCount(json.data.count ?? 0)
    else setLocalLine(variantId, json.data.quantity)
    return { ok: true, lowered: json.data.lowered, quantity: json.data.quantity }
  } catch {
    return { ok: false, message: failed }
  }
}
