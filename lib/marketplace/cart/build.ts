// Ticket 225. The cart's rules, pure: what a line may hold, what happens to a
// line that can't be bought any more, how a signed-out cart merges in at
// sign-in, and the CartView the page shows. getCart.ts feeds these from the
// database; tests/cart-225.test.ts feeds them by hand.

import { LOW_STOCK_SHOWN_AT, MAX_CART_LINES, MAX_LINE_QUANTITY } from './constants'
import { shopShipping } from './shipping'
import type {
  CartCatalog,
  CartLine,
  CartShop,
  CartView,
  CatalogVariant,
  RemovedReason,
  StoredLine,
} from './types'

/** Why a variant can't be bought now, or null when it can. */
export function unsellableReason(v: CatalogVariant | undefined): RemovedReason | null {
  if (!v) return 'unavailable'
  if (v.available === 0) return 'sold_out'
  if (!v.isActive || v.priceCents === null || !v.productPurchasable) return 'unavailable'
  return null
}

/** The most one line of this variant may hold. */
export function lineCap(v: CatalogVariant): number {
  return v.available === null ? MAX_LINE_QUANTITY : Math.min(MAX_LINE_QUANTITY, v.available)
}

export function removedNotice(itemName: string, reason: RemovedReason): string {
  return reason === 'sold_out'
    ? `${itemName} sold out and was removed.`
    : `${itemName} is no longer available and was removed.`
}

export function loweredNotice(itemName: string, left: number): string {
  return `${itemName} now has ${left} left.`
}

export interface Normalized {
  lines: StoredLine[]
  removed: { variantId: string; reason: RemovedReason }[]
  lowered: { variantId: string; quantity: number }[]
  notices: string[]
}

/**
 * One line per variant (per cart or saved-for-later). A guest cart lives in
 * the browser, so two lines for one variant can come back; each would pass
 * the stock cap alone, and checkout keys its items by variant.
 */
function mergeDuplicates(lines: StoredLine[]): StoredLine[] {
  const at = new Map<string, number>()
  const out: StoredLine[] = []
  for (const line of lines) {
    const key = `${line.variantId}:${line.savedForLater ? 1 : 0}`
    const i = at.get(key)
    if (i === undefined) {
      at.set(key, out.length)
      out.push(line)
    } else {
      out[i] = { ...out[i]!, quantity: out[i]!.quantity + line.quantity }
    }
  }
  return out
}

/**
 * Drops lines that can't be bought and lowers lines above stock, each with
 * one notice. Saved lines stay put: one that can't be bought shows as
 * unavailable there, and one above stock is lowered without a notice. A line
 * whose variant no longer exists at all is dropped, saved or not.
 */
export function normalizeLines(lines: StoredLine[], catalog: CartCatalog): Normalized {
  const out: Normalized = { lines: [], removed: [], lowered: [], notices: [] }
  for (const line of mergeDuplicates(lines)) {
    const v = catalog.variants.get(line.variantId)
    const reason = unsellableReason(v)
    if (!v || (reason && !line.savedForLater)) {
      out.removed.push({ variantId: line.variantId, reason: reason ?? 'unavailable' })
      if (!line.savedForLater) out.notices.push(removedNotice(v?.itemName ?? 'An item', reason ?? 'unavailable'))
      continue
    }
    if (reason) {
      out.lines.push(line)
      continue
    }
    const cap = lineCap(v)
    if (line.quantity > cap) {
      out.lines.push({ ...line, quantity: cap })
      out.lowered.push({ variantId: line.variantId, quantity: cap })
      // Lowered to fit the 20 a line limit is not news; lowered to stock is.
      if (!line.savedForLater && v.available !== null && v.available < MAX_LINE_QUANTITY) {
        out.notices.push(loweredNotice(v.itemName, cap))
      }
      continue
    }
    out.lines.push(line)
  }
  return out
}

export type AddResult =
  | { ok: true; quantity: number; lowered: boolean }
  | { ok: false; reason: RemovedReason | 'line_cap' }

/**
 * Adding `add` units to a line that holds `current`. The result never passes
 * stock or 20; `lowered` says it was capped. `lineCount` is the cart's lines
 * before this add, for the 50-line cap on a new line.
 */
export function addToLine(
  v: CatalogVariant | undefined,
  current: number,
  add: number,
  lineCount: number
): AddResult {
  const reason = unsellableReason(v)
  if (reason || !v) return { ok: false, reason: reason ?? 'unavailable' }
  if (current === 0 && lineCount >= MAX_CART_LINES) return { ok: false, reason: 'line_cap' }
  const cap = lineCap(v)
  const want = current + add
  return { ok: true, quantity: Math.min(want, cap), lowered: want > cap }
}

/**
 * The signed-out cart meeting the signed-in one. For a variant in both, the
 * larger quantity wins; nothing goes above stock or 20, a variant that can't
 * be bought is skipped, and new lines stop at 50. Returns the lines to write
 * (only those that change).
 */
export function mergeLines(db: StoredLine[], local: StoredLine[], catalog: CartCatalog): StoredLine[] {
  const existing = new Map(db.map((l) => [l.variantId, l]))
  const wanted = new Map<string, StoredLine>()
  for (const l of local) {
    const prior = wanted.get(l.variantId)
    if (!prior || l.quantity > prior.quantity) wanted.set(l.variantId, l)
  }

  const writes: StoredLine[] = []
  let lineCount = db.length
  for (const l of wanted.values()) {
    const v = catalog.variants.get(l.variantId)
    if (!v || unsellableReason(v)) continue
    const cap = lineCap(v)
    const have = existing.get(l.variantId)
    if (have) {
      const quantity = Math.min(Math.max(have.quantity, l.quantity), cap)
      if (quantity !== have.quantity) writes.push({ ...have, quantity })
      continue
    }
    if (lineCount >= MAX_CART_LINES) continue
    lineCount += 1
    writes.push({ variantId: l.variantId, quantity: Math.max(1, Math.min(l.quantity, cap)), savedForLater: l.savedForLater })
  }
  return writes
}

function toCartLine(line: StoredLine, v: CatalogVariant): CartLine {
  const unitCents = v.priceCents ?? 0
  const sellable = unsellableReason(v) === null
  return {
    variantId: v.variantId,
    productName: v.productName,
    productSlug: v.productSlug,
    optionsLabel: v.optionsLabel,
    itemName: v.itemName,
    image: v.image,
    productKind: v.productKind,
    unitCents,
    quantity: line.quantity,
    lineCents: unitCents * line.quantity,
    maxQuantity: sellable ? lineCap(v) : line.quantity,
    left: v.available !== null && v.available <= LOW_STOCK_SHOWN_AT ? v.available : null,
    available: sellable,
  }
}

/** Lines (already normalized) grouped by shop, with shipping and totals. */
export function buildCartView(lines: StoredLine[], catalog: CartCatalog, notices: string[] = []): CartView {
  const shops = new Map<string, CartShop>()
  const saved: CartLine[] = []

  for (const line of lines) {
    const v = catalog.variants.get(line.variantId)
    if (!v) continue
    const cartLine = toCartLine(line, v)
    if (line.savedForLater) {
      saved.push(cartLine)
      continue
    }
    let shop = shops.get(v.listingId)
    if (!shop) {
      const s = catalog.shops.get(v.listingId)
      shop = {
        listingId: v.listingId,
        name: s?.name ?? 'Shop',
        slug: s?.slug ?? '',
        place: s?.place ?? null,
        returnsLabel: s?.returnsLabel ?? null,
        lines: [],
        units: 0,
        subtotalCents: 0,
        shippingCents: 0,
        freeOverCents: null,
        freeApplied: false,
        shipsIn: null,
        digitalOnly: true,
      }
      shops.set(v.listingId, shop)
    }
    shop.lines.push(cartLine)
    shop.units += cartLine.quantity
    shop.subtotalCents += cartLine.lineCents
  }

  for (const shop of shops.values()) {
    const shipping = shopShipping(
      shop.lines.map((l) => {
        const v = catalog.variants.get(l.variantId)!
        return {
          productKind: l.productKind,
          shippingProfileId: v.shippingProfileId,
          quantity: l.quantity,
          lineCents: l.lineCents,
        }
      }),
      catalog.profiles
    )
    Object.assign(shop, shipping)
  }

  const list = [...shops.values()]
  const subtotalCents = list.reduce((sum, s) => sum + s.subtotalCents, 0)
  const shippingCents = list.reduce((sum, s) => sum + s.shippingCents, 0)
  return {
    shops: list,
    saved,
    notices,
    itemCount: list.reduce((sum, s) => sum + s.units, 0),
    subtotalCents,
    shippingCents,
    totalCents: subtotalCents + shippingCents,
  }
}

/** Money on the cart: always cents, "$6.00". */
export function formatCartCents(cents: number): string {
  return (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })
}
