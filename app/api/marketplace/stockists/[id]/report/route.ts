import { NextResponse, type NextRequest } from 'next/server'

import { isFeatureEnabled } from '@/lib/env'
import { reportStockistMissing } from '@/lib/marketplace/stockists'
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limit'
import { createClient, createServiceClient } from '@/lib/supabase/server'

// =============================================================================
// POST /api/marketplace/stockists/[id]/report (ticket 213)
// =============================================================================
// "Tell us it's not there" on a stockist row. Anyone can send it, signed in or
// not. It sets reported_missing_at on an approved row the caller can see; the
// row keeps showing, with its date in amber, until the brand updates it.
//
// No shopper data is stored and no list of reports is kept: the only trace is
// the salted hash the rate limiter already keeps for every public endpoint.
// One report per IP per row per hour, and 20 per IP per hour overall, so ten
// quick taps write once and then answer 429.
// =============================================================================

const PER_ROW_LIMIT = 1
const PER_IP_LIMIT = 20
const WINDOW_SECONDS = 60 * 60

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  if (!isFeatureEnabled('marketplaceOpen')) {
    return NextResponse.json({ error: 'Not found.', code: 'NOT_FOUND' }, { status: 404 })
  }
  const { id } = await params
  const ip = getClientIp(req.headers)

  const rowOk = await checkRateLimit({
    bucket: 'stockist_report',
    identifier: `ip:${ip}:${id}`,
    limit: PER_ROW_LIMIT,
    windowSeconds: WINDOW_SECONDS,
  })
  const ipOk =
    rowOk &&
    (await checkRateLimit({
      bucket: 'stockist_report_ip',
      identifier: `ip:${ip}`,
      limit: PER_IP_LIMIT,
      windowSeconds: WINDOW_SECONDS,
    }))
  if (!rowOk || !ipOk) {
    return NextResponse.json(
      { error: 'Thanks, we already have this one.', code: 'RATE_LIMITED' },
      { status: 429, headers: { 'Retry-After': String(WINDOW_SECONDS) } }
    )
  }

  const result = await reportStockistMissing(await createClient(), createServiceClient(), id)
  if (!result.ok) {
    return result.code === 'NOT_FOUND'
      ? NextResponse.json({ error: 'That store row could not be found.', code: 'NOT_FOUND' }, { status: 404 })
      : NextResponse.json({ error: 'Could not send. Try again.', code: 'DB_ERROR' }, { status: 500 })
  }
  return NextResponse.json({ ok: true })
}
