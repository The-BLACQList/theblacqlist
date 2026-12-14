import { NextRequest, NextResponse } from 'next/server'

import { applyResult, callbackTokenValid, readResult, scaniiConfig } from '@/lib/marketplace/fileScan'
import { createServiceClient } from '@/lib/supabase/server'

/**
 * =============================================================================
 * Scanii's callback for a finished file scan (lib/marketplace/fileScan.ts)
 * =============================================================================
 *
 * ?f= is the product file and ?t= an HMAC of it under SCANII_SECRET, so a
 * stranger can't call this for a file. The body is not trusted: the result is
 * read from Scanii by the scan id we stored, and recorded once. Anything we
 * can't use now (an old scan, a file already decided or removed, Scanii slow
 * to answer) gets a 200; the cron's sweep picks up what is left.
 * =============================================================================
 */

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

export async function POST(request: NextRequest): Promise<NextResponse> {
  const fileId = request.nextUrl.searchParams.get('f') ?? ''
  const token = request.nextUrl.searchParams.get('t')
  if (!UUID.test(fileId) || !callbackTokenValid(fileId, token)) {
    return NextResponse.json({ error: 'not found' }, { status: 404 })
  }
  const cfg = scaniiConfig()
  if (!cfg) return NextResponse.json({ error: 'not found' }, { status: 404 })

  const service = createServiceClient()
  const { data: file, error } = await service
    .from('product_files')
    .select('id, product_id, filename, scan_id, scan_status')
    .eq('id', fileId)
    .maybeSingle()
  if (error) {
    console.error(`[file-scan] callback read ${fileId} failed (${error.code})`)
    return NextResponse.json({ ok: false }, { status: 500 })
  }
  if (!file || file.scan_status !== 'not_scanned' || !file.scan_id) return NextResponse.json({ ok: true })

  const result = await readResult(cfg, file.scan_id)
  if (result.state !== 'done') return NextResponse.json({ ok: true, state: result.state })
  try {
    const status = await applyResult(service, file, file.scan_id, result.findings)
    return NextResponse.json({ ok: true, state: status })
  } catch (err) {
    console.error('[file-scan] callback failed:', err instanceof Error ? err.message : err)
    return NextResponse.json({ ok: false }, { status: 500 })
  }
}
