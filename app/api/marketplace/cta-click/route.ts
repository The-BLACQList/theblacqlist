import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { trackServerEvent } from '@/lib/analytics/server'

export async function POST(req: NextRequest): Promise<NextResponse> {
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON.', code: 'VALIDATION_ERROR' }, { status: 400 })
  }

  if (!body || typeof body !== 'object') {
    return NextResponse.json(
      { error: 'Request body required.', code: 'VALIDATION_ERROR' },
      { status: 400 }
    )
  }

  const { entity_type, entity_id, cta_type, listing_id, destination_url, store_id } = body as Record<
    string,
    unknown
  >

  if (!entity_type || !['listing', 'product', 'service'].includes(entity_type as string)) {
    return NextResponse.json(
      { error: 'Invalid entity_type.', code: 'VALIDATION_ERROR' },
      { status: 400 }
    )
  }
  if (!entity_id || typeof entity_id !== 'string') {
    return NextResponse.json(
      { error: 'entity_id is required.', code: 'VALIDATION_ERROR' },
      { status: 400 }
    )
  }
  // A directory product (ticket 217) has no listing: its Online rows and Meet
  // the Maker link count with the product alone, plus the store for Online.
  const needsListing = entity_type !== 'product'
  if (needsListing ? !listing_id || typeof listing_id !== 'string' : listing_id != null && typeof listing_id !== 'string') {
    return NextResponse.json(
      { error: 'listing_id is required.', code: 'VALIDATION_ERROR' },
      { status: 400 }
    )
  }
  if (
    !destination_url ||
    typeof destination_url !== 'string' ||
    !destination_url.startsWith('https://')
  ) {
    return NextResponse.json(
      { error: 'destination_url must be a valid https URL.', code: 'VALIDATION_ERROR' },
      { status: 400 }
    )
  }
  if (store_id != null && typeof store_id !== 'string') {
    return NextResponse.json({ error: 'Invalid store_id.', code: 'VALIDATION_ERROR' }, { status: 400 })
  }
  if (cta_type && typeof cta_type !== 'string') {
    return NextResponse.json(
      { error: 'Invalid cta_type.', code: 'VALIDATION_ERROR' },
      { status: 400 }
    )
  }

  // Best-effort: associate user_id if a session exists
  let userId: string | null = null
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    userId = user?.id ?? null
  } catch {
    // fire-and-forget — no session is OK
  }

  // This was `void serviceClient.from('analytics_events').insert({...})` until
  // ticket 241 (2026-11-21), which inserted nothing: a PostgREST builder only
  // sends its request when something awaits it, and `void` does not. So no
  // storefront click was ever recorded. trackServerEvent awaits the insert
  // inside after(), off the response path (same fix as /api/analytics/event,
  // 2026-08-11).
  trackServerEvent({
    event_name: 'cta_click',
    entity_id: entity_id as string,
    entity_type: entity_type as string,
    user_id: userId,
    properties: {
      cta_type: (cta_type as string | null | undefined) ?? 'visit-website',
      listing_id: (listing_id as string | null | undefined) ?? null,
      destination_url,
      ...(typeof store_id === 'string' ? { store_id } : {}),
    },
  })

  return NextResponse.json({ data: { success: true } })
}
