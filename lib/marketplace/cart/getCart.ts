import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'

import { createServiceClient } from '@/lib/supabase/server'
import type { Database } from '@/lib/supabase/types'

import { addToLine, buildCartView, lineCap, mergeLines, normalizeLines, type AddResult } from './build'
import { loadCartCatalog } from './catalog'
import { MAX_CART_LINES, MAX_LINE_QUANTITY } from './constants'
import type { CartView, StoredLine } from './types'

// Ticket 225. The signed-in cart in the database, and the quote for a
// signed-out one. Cart rows are read and written with the shopper's own
// client, so RLS keeps each cart to its owner; the catalog is read with the
// service role (catalog.ts).
//
// Every read normalizes: lines that can't be bought are dropped and lines
// above stock are lowered, in the database too, so each notice shows once.

type UserClient = SupabaseClient<Database>

interface DbCart {
  cartId: string | null
  lines: StoredLine[]
}

async function readDbCart(supabase: UserClient, userId: string): Promise<DbCart> {
  const { data: cart, error } = await supabase.from('carts').select('id').eq('profile_id', userId).maybeSingle()
  if (error) throw new Error('cart: read failed')
  if (!cart) return { cartId: null, lines: [] }
  const { data: items, error: itemsError } = await supabase
    .from('cart_items')
    .select('variant_id, quantity, saved_for_later')
    .eq('cart_id', cart.id)
    .order('added_at', { ascending: true })
    .limit(MAX_CART_LINES)
  if (itemsError) throw new Error('cart: lines read failed')
  return {
    cartId: cart.id,
    lines: (items ?? []).map((i) => ({
      variantId: i.variant_id,
      quantity: i.quantity,
      savedForLater: i.saved_for_later,
    })),
  }
}

async function ensureCartId(supabase: UserClient, userId: string): Promise<string> {
  const { data, error } = await supabase
    .from('carts')
    .upsert({ profile_id: userId }, { onConflict: 'profile_id', ignoreDuplicates: false })
    .select('id')
    .single()
  if (error || !data) throw new Error('cart: create failed')
  return data.id
}

/** The signed-in cart, normalized, with the changes saved. */
export async function getCartForUser(supabase: UserClient, userId: string): Promise<CartView> {
  const { cartId, lines } = await readDbCart(supabase, userId)
  if (!cartId || lines.length === 0) return buildCartView([], { variants: new Map(), shops: new Map(), profiles: new Map() })

  const catalog = await loadCartCatalog(createServiceClient(), lines.map((l) => l.variantId))
  const normalized = normalizeLines(lines, catalog)

  if (normalized.removed.length > 0) {
    await supabase
      .from('cart_items')
      .delete()
      .eq('cart_id', cartId)
      .in(
        'variant_id',
        normalized.removed.map((r) => r.variantId)
      )
  }
  for (const l of normalized.lowered) {
    await supabase.from('cart_items').update({ quantity: l.quantity }).eq('cart_id', cartId).eq('variant_id', l.variantId)
  }

  return buildCartView(normalized.lines, catalog, normalized.notices)
}

/** Header count: units in the cart, saved lines left out. No normalizing. */
export async function getCartCount(supabase: UserClient, userId: string): Promise<number> {
  const { data } = await supabase
    .from('cart_items')
    .select('quantity, carts!inner(profile_id)')
    .eq('carts.profile_id', userId)
    .eq('saved_for_later', false)
  return (data ?? []).reduce((sum, r) => sum + r.quantity, 0)
}

/**
 * A signed-out cart, priced. Also returns the lines as they should now be
 * kept in localStorage (dropped and lowered applied).
 */
export async function quoteLines(lines: StoredLine[]): Promise<{ view: CartView; lines: StoredLine[] }> {
  const catalog = await loadCartCatalog(
    createServiceClient(),
    lines.map((l) => l.variantId)
  )
  const normalized = normalizeLines(lines, catalog)
  return { view: buildCartView(normalized.lines, catalog, normalized.notices), lines: normalized.lines }
}

/**
 * Checks an add against stock. Signed in, it writes the line; signed out,
 * `current` is what the browser's cart holds and nothing is written.
 */
export async function addItem(args: {
  supabase: UserClient
  userId: string | null
  variantId: string
  quantity: number
  current?: number
  lineCount?: number
}): Promise<AddResult & { count?: number }> {
  const catalog = await loadCartCatalog(createServiceClient(), [args.variantId])
  const v = catalog.variants.get(args.variantId)

  if (!args.userId) {
    return addToLine(v, args.current ?? 0, args.quantity, args.lineCount ?? 0)
  }

  const { cartId, lines } = await readDbCart(args.supabase, args.userId)
  const have = lines.find((l) => l.variantId === args.variantId)
  const result = addToLine(v, have?.quantity ?? 0, args.quantity, lines.length)
  if (!result.ok) return result

  const id = cartId ?? (await ensureCartId(args.supabase, args.userId))
  const { error } = await args.supabase
    .from('cart_items')
    .upsert(
      { cart_id: id, variant_id: args.variantId, quantity: result.quantity, saved_for_later: false },
      { onConflict: 'cart_id,variant_id' }
    )
  if (error) throw new Error('cart: add failed')
  return { ...result, count: await getCartCount(args.supabase, args.userId) }
}

/** Sets a line's quantity or moves it to or from Saved for Later. */
export async function updateItem(args: {
  supabase: UserClient
  userId: string
  variantId: string
  quantity?: number
  savedForLater?: boolean
}): Promise<CartView> {
  const { cartId } = await readDbCart(args.supabase, args.userId)
  if (cartId) {
    const patch: { quantity?: number; saved_for_later?: boolean } = {}
    if (args.savedForLater !== undefined) patch.saved_for_later = args.savedForLater
    if (args.quantity !== undefined) {
      const catalog = await loadCartCatalog(createServiceClient(), [args.variantId])
      const v = catalog.variants.get(args.variantId)
      patch.quantity = Math.max(1, Math.min(args.quantity, v ? lineCap(v) : MAX_LINE_QUANTITY))
    }
    await args.supabase.from('cart_items').update(patch).eq('cart_id', cartId).eq('variant_id', args.variantId)
  }
  return getCartForUser(args.supabase, args.userId)
}

export async function removeItem(supabase: UserClient, userId: string, variantId: string): Promise<CartView> {
  const { cartId } = await readDbCart(supabase, userId)
  if (cartId) await supabase.from('cart_items').delete().eq('cart_id', cartId).eq('variant_id', variantId)
  return getCartForUser(supabase, userId)
}

/** The signed-out cart joining the signed-in one at sign-in. */
export async function mergeIntoUserCart(supabase: UserClient, userId: string, local: StoredLine[]): Promise<CartView> {
  if (local.length > 0) {
    const { cartId, lines } = await readDbCart(supabase, userId)
    const catalog = await loadCartCatalog(createServiceClient(), [
      ...lines.map((l) => l.variantId),
      ...local.map((l) => l.variantId),
    ])
    const writes = mergeLines(lines, local, catalog)
    if (writes.length > 0) {
      const id = cartId ?? (await ensureCartId(supabase, userId))
      const { error } = await supabase.from('cart_items').upsert(
        writes.map((w) => ({
          cart_id: id,
          variant_id: w.variantId,
          quantity: w.quantity,
          saved_for_later: w.savedForLater,
        })),
        { onConflict: 'cart_id,variant_id' }
      )
      if (error) throw new Error('cart: merge failed')
    }
  }
  return getCartForUser(supabase, userId)
}
