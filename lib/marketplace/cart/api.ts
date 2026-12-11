import 'server-only'

import { NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'

import { isShopSelling } from '@/lib/marketplace/purchasable'
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit'
import { createClient } from '@/lib/supabase/server'
import type { Database } from '@/lib/supabase/types'

import { CART_RATE_LIMIT, MAX_CART_LINES, MAX_LINE_QUANTITY } from './constants'

// Ticket 225. What every /api/cart route does first: 404 while the Shop is
// not selling (FEATURE_CART and FEATURE_MARKETPLACE_OPEN), then the 'cart'
// rate limit, per user when signed in and per IP when not.

export interface CartContext {
  supabase: SupabaseClient<Database>
  userId: string | null
  /** The signed-in shopper's email, for checkout (226). */
  email: string | null
}

export function cartJson(status: number, error: string, code: string): NextResponse {
  return NextResponse.json({ error, code }, { status })
}

export const notFound = () => cartJson(404, 'Not found.', 'NOT_FOUND')
export const signInRequired = () => cartJson(401, 'Sign in to use your cart.', 'AUTH_REQUIRED')

export async function openCartRequest(headers: Headers): Promise<CartContext | NextResponse> {
  if (!isShopSelling()) return notFound()
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  const allowed = await checkRateLimit({
    bucket: 'cart',
    identifier: user ? `user:${user.id}` : getClientIp(headers),
    limit: CART_RATE_LIMIT,
  })
  if (!allowed) return cartJson(429, 'Too many requests.', 'RATE_LIMITED')
  return { supabase, userId: user?.id ?? null, email: user?.email ?? null }
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json()
  } catch {
    return null
  }
}

export function invalid(error: z.ZodError): NextResponse {
  return NextResponse.json(
    { error: 'Validation failed', code: 'VALIDATION_ERROR', fields: error.flatten().fieldErrors },
    { status: 400 }
  )
}

const variantId = z.string().uuid()
const quantity = z.number().int().min(1).max(MAX_LINE_QUANTITY)

export const lineSchema = z.object({
  variantId,
  quantity,
  savedForLater: z.boolean().optional().default(false),
})
export const linesSchema = z.object({ lines: z.array(lineSchema).max(MAX_CART_LINES) })

export const addSchema = z.object({
  variantId,
  quantity,
  /** Signed out: what the browser's cart already holds of this variant. */
  current: z.number().int().min(0).max(MAX_LINE_QUANTITY).optional(),
  /** Signed out: lines in the browser's cart, for the 50-line cap. */
  lineCount: z.number().int().min(0).max(MAX_CART_LINES).optional(),
})

export const patchSchema = z
  .object({ variantId, quantity: quantity.optional(), savedForLater: z.boolean().optional() })
  .refine((b) => b.quantity !== undefined || b.savedForLater !== undefined, { message: 'Nothing to change.' })

export const deleteSchema = z.object({ variantId })
