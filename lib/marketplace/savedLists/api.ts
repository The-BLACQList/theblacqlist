import 'server-only'

import { NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'

import { isFeatureEnabled } from '@/lib/env'
import { checkRateLimit } from '@/lib/security/rate-limit'
import { createClient } from '@/lib/supabase/server'
import type { Database } from '@/lib/supabase/types'

import { SAVE_COPY, SAVED_LISTS_RATE_LIMIT, SAVED_LISTS_RATE_WINDOW_SECONDS } from './shared'
import { SavedListsError } from './server'

// Ticket 219. What every Saved Lists route does first: 404 while the Shop is
// closed (FEATURE_MARKETPLACE_OPEN), 401 signed out (Q5 A, sign in only to
// save), then the rate limit per account. The client is the shopper's own,
// so RLS (owner only) applies to every read and write.

export interface SavedListsContext {
  supabase: SupabaseClient<Database>
  userId: string
}

export function listsJson(status: number, error: string, code: string): NextResponse {
  return NextResponse.json({ error, code }, { status })
}

export const badRequest = () => listsJson(400, 'Check the list and try again.', 'BAD_REQUEST')

export function fromError(err: unknown): NextResponse {
  if (err instanceof SavedListsError) {
    if (err.code === 'FULL') return listsJson(409, SAVE_COPY.full, 'FULL')
    if (err.code === 'NOT_FOUND') return listsJson(404, 'Not found.', 'NOT_FOUND')
  }
  return listsJson(500, SAVE_COPY.failed, 'FAILED')
}

export async function openSavedListsRequest(): Promise<SavedListsContext | NextResponse> {
  if (!isFeatureEnabled('marketplaceOpen')) return listsJson(404, 'Not found.', 'NOT_FOUND')
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return listsJson(401, 'Sign in to save your lists.', 'AUTH_REQUIRED')
  const allowed = await checkRateLimit({
    bucket: 'saved_lists',
    identifier: `user:${user.id}`,
    limit: SAVED_LISTS_RATE_LIMIT,
    windowSeconds: SAVED_LISTS_RATE_WINDOW_SECONDS,
  })
  if (!allowed) return listsJson(429, 'Too many requests. Try again in a few minutes.', 'RATE_LIMITED')
  return { supabase, userId: user.id }
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json()
  } catch {
    return null
  }
}
