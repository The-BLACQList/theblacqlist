import { NextRequest, NextResponse } from 'next/server'

import { untyped } from '@/lib/actions/saved-lists/shared'
import { isFeatureEnabled } from '@/lib/env'
import { keysFromRows, parseSaveTarget, SAVE_KEYS_LIMIT, saveColumn, type SaveTarget } from '@/lib/marketplace/productSaves'
import { createClient, createServiceClient } from '@/lib/supabase/server'

// Track 3d Save Products. Reads and writes run as the shopper, so the
// product_saves RLS policies are the boundary. The service client only checks
// that the item is one the Shop shows, never touches a save.

const UNIQUE_VIOLATION = '23505'
const noStore = { 'Cache-Control': 'private, no-store' }

async function shopper() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return { supabase, user }
}

function bad(message: string, status = 400, code = 'VALIDATION_ERROR') {
  return NextResponse.json({ error: message, code }, { status, headers: noStore })
}

/** True when the item is one the Shop shows: an approved, unhidden seller item or a listed directory item. */
async function itemExists(t: SaveTarget): Promise<boolean> {
  const db = createServiceClient()
  if (t.kind === 'seller') {
    const { data } = await db
      .from('marketplace_products')
      .select('id')
      .eq('id', t.id)
      .not('approved_at', 'is', null)
      .is('hidden_at', null)
      .maybeSingle()
    return Boolean(data)
  }
  const { data } = await db.from('directory_products').select('id').eq('id', t.id).eq('status', 'listed').maybeSingle()
  return Boolean(data)
}

// GET /api/product-saves: the signed-in shopper's saved item keys.
export async function GET() {
  if (!isFeatureEnabled('marketplaceOpen')) return NextResponse.json({ signedIn: false, keys: [] }, { headers: noStore })
  const { supabase, user } = await shopper()
  if (!user) return NextResponse.json({ signedIn: false, keys: [] }, { headers: noStore })
  const { data, error } = await untyped(supabase)
    .from('product_saves')
    .select('product_id, directory_product_id')
    .eq('profile_id', user.id)
    .order('created_at', { ascending: false })
    .limit(SAVE_KEYS_LIMIT)
  if (error) return bad('Couldn’t read saves.', 500, 'SERVER_ERROR')
  return NextResponse.json(
    { signedIn: true, keys: keysFromRows((data ?? []) as { product_id: string | null; directory_product_id: string | null }[]) },
    { headers: noStore }
  )
}

// POST /api/product-saves { kind, id }: save an item.
export async function POST(request: NextRequest) {
  if (!isFeatureEnabled('marketplaceOpen')) return bad('Not found.', 404, 'NOT_FOUND')
  const { supabase, user } = await shopper()
  if (!user) return bad('Authentication required.', 401, 'AUTH_REQUIRED')

  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return bad('Invalid request body.')
  }
  const target = parseSaveTarget(body?.kind, body?.id)
  if (!target) return bad('kind and id are required.')
  if (!(await itemExists(target))) return bad('Item not found.', 404, 'NOT_FOUND')

  const { error } = await untyped(supabase)
    .from('product_saves')
    .insert({ profile_id: user.id, [saveColumn(target.kind)]: target.id })
  if (error && error.code !== UNIQUE_VIOLATION) return bad('Couldn’t save. Try again.', 500, 'SERVER_ERROR')
  return NextResponse.json({ data: { saved: true, ...target } }, { status: 201, headers: noStore })
}

// DELETE /api/product-saves?kind=&id=: remove a save.
export async function DELETE(request: NextRequest) {
  const { supabase, user } = await shopper()
  if (!user) return bad('Authentication required.', 401, 'AUTH_REQUIRED')
  const target = parseSaveTarget(request.nextUrl.searchParams.get('kind'), request.nextUrl.searchParams.get('id'))
  if (!target) return bad('kind and id are required.')
  const { error } = await untyped(supabase)
    .from('product_saves')
    .delete()
    .eq('profile_id', user.id)
    .eq(saveColumn(target.kind), target.id)
  if (error) return bad('Couldn’t remove. Try again.', 500, 'SERVER_ERROR')
  return new NextResponse(null, { status: 204, headers: noStore })
}
