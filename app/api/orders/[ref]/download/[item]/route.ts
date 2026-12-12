import { NextResponse } from 'next/server'

import { downloadFile } from '@/lib/marketplace/orders/downloads'
import { orderPath } from '@/lib/marketplace/orders/constants'
import { PUBLIC_REF_PATTERN } from '@/lib/marketplace/orders/publicRef'
import { createClient, createServiceClient } from '@/lib/supabase/server'

// Ticket 228. One download of a digital item: the signed-in shopper who owns
// the order gets a 302 to a 15 minute signed link. ?file= picks one file when
// an item has several (the first file otherwise).

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function GET(request: Request, { params }: { params: Promise<{ ref: string; item: string }> }) {
  const { ref, item } = await params
  const file = new URL(request.url).searchParams.get('file')
  if (!UUID.test(item) || (file !== null && !UUID.test(file)) || !PUBLIC_REF_PATTERN.test(ref)) {
    return NextResponse.json({ error: 'Not found.' }, { status: 404 })
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    const back = orderPath(ref)
    return NextResponse.redirect(new URL(`/sign-in?next=${encodeURIComponent(back)}`, request.url), 302)
  }

  const result = await downloadFile(createServiceClient(), {
    ref,
    orderItemId: item,
    fileId: file,
    userId: user.id,
  })
  if (!result.ok) {
    return NextResponse.json({ error: result.message }, { status: result.status, headers: { 'Cache-Control': 'no-store' } })
  }
  const res = NextResponse.redirect(result.url, 302)
  res.headers.set('Cache-Control', 'no-store')
  return res
}
