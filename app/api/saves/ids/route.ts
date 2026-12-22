import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

const NO_STORE = { headers: { 'Cache-Control': 'private, no-store' } }

/**
 * GET /api/saves/ids — the signed-in visitor's saved listing ids (ticket 436).
 * The map's list comes from one cached feed for everyone, so its bookmarks are
 * marked from this. Signed out is an ordinary visit, not an error: no ids.
 */
export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ ids: [] }, NO_STORE)

  const { data, error } = await supabase
    .from('saves')
    .select('listing_id')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(1000)
  if (error) {
    return NextResponse.json({ error: 'Failed to fetch saves.', code: 'SERVER_ERROR' }, { status: 500 })
  }
  return NextResponse.json({ ids: data.map((row) => row.listing_id) }, NO_STORE)
}
