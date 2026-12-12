import 'server-only'

import { NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'

import { isFeatureEnabled } from '@/lib/env'
import { checkRateLimit, getClientIp, type RateLimitBucket } from '@/lib/security/rate-limit'
import { createClient } from '@/lib/supabase/server'
import type { Database } from '@/lib/supabase/types'

import { RATE_WINDOW_SECONDS } from './shared'

// Ticket 214. What every My Stores route does first: 404 while the Shop is
// closed (FEATURE_MARKETPLACE_OPEN), then the rate limit, per user when
// signed in and per IP when not.

export interface MyStoresContext {
  supabase: SupabaseClient<Database>
  userId: string | null
}

export function storesJson(status: number, error: string, code: string): NextResponse {
  return NextResponse.json({ error, code }, { status })
}

export const signInRequired = () => storesJson(401, 'Sign in to save your stores.', 'AUTH_REQUIRED')
export const failed = () => storesJson(500, 'We could not save your stores. Try again.', 'FAILED')

export async function openMyStoresRequest(
  headers: Headers,
  bucket: Extract<RateLimitBucket, 'stores_near' | 'my_stores'>,
  limit: number
): Promise<MyStoresContext | NextResponse> {
  if (!isFeatureEnabled('marketplaceOpen')) return storesJson(404, 'Not found.', 'NOT_FOUND')
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  const allowed = await checkRateLimit({
    bucket,
    identifier: user ? `user:${user.id}` : getClientIp(headers),
    limit,
    windowSeconds: RATE_WINDOW_SECONDS,
  })
  if (!allowed) return storesJson(429, 'Too many requests. Try again in a few minutes.', 'RATE_LIMITED')
  return { supabase, userId: user?.id ?? null }
}

export async function readBody(req: Request): Promise<Record<string, unknown>> {
  try {
    const body: unknown = await req.json()
    return body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}
