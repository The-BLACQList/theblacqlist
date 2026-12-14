import 'server-only'

import { createHmac, timingSafeEqual } from 'node:crypto'

import { adminNotificationRecipients } from '@/lib/email/adminRecipients'
import { sendEmail } from '@/lib/email/resend'
import { FileCheckAlertEmail, fileCheckAlertSubject, type FileCheckAlertKind } from '@/lib/email/templates/shop-order'
import { getAppUrl } from '@/lib/env'
import { PRODUCT_FILE_BUCKET } from '@/lib/marketplace/digitalFileTypes'
import { safely } from '@/lib/marketplace/orders/notify'
import type { createServiceClient } from '@/lib/supabase/server'

// =============================================================================
// Digital file scan (Shop sweep; founder call 2026-12-12, Scanii 2026-12-14)
// =============================================================================
// A seller's download file starts not_scanned, and buyers get clean files and
// no others (20270106: media ready and grant_downloads). Files run to 200 MB,
// past what a function takes in one body, so we never send the bytes:
//
//   1. requestScan hands Scanii a signed link to the file (1 hour) and asks it
//      to fetch and scan it (POST /v2.2/files/fetch). Scanii answers with a
//      scan id at once and does the work in the background.
//   2. When it is done Scanii calls /api/marketplace/file-scan. The callback
//      URL carries an HMAC of the file id; the body is not trusted, the route
//      reads the result by the scan id we stored (GET /v2.2/files/{id}).
//   3. The marketplace-transfers cron (every 15 minutes) runs runFileScans:
//      it reads results the callback missed (a Preview behind Deployment
//      Protection never gets one) and asks for scans of files not yet sent.
//
// A result with no findings is clean. NSFW findings are ignored: they are
// content tags, and product review handles content. Any other finding marks
// the file flagged, and a person is told. A file Scanii never answers for is
// asked again each hour, 5 times, and then a person is told.
//
// SCANII_KEY and SCANII_SECRET are server-only and never logged. Unset, no
// scan runs and digital products can't be bought, which is the safe side.
// SCANII_ENDPOINT picks the region (US1 by default).
// =============================================================================

type Service = ReturnType<typeof createServiceClient>

const DEFAULT_ENDPOINT = 'https://api-us1.scanii.com'
const FETCH_LINK_SECONDS = 60 * 60
const REQUEST_TIMEOUT_MS = 15_000
/** How long a scan gets before the sweep reads its result. */
export const RESULT_AFTER_MS = 2 * 60 * 1000
/** How long a scan gets before it is asked again. */
export const RETRY_AFTER_MS = 60 * 60 * 1000
export const MAX_SCAN_ATTEMPTS = 5
const SWEEP_BATCH = 25
const TOKEN_LENGTH = 32

export interface ScaniiConfig {
  endpoint: string
  key: string
  secret: string
}

export function scaniiConfig(): ScaniiConfig | null {
  const key = process.env.SCANII_KEY?.trim()
  const secret = process.env.SCANII_SECRET?.trim()
  if (!key || !secret) return null
  const endpoint = (process.env.SCANII_ENDPOINT?.trim() || DEFAULT_ENDPOINT).replace(/\/+$/, '')
  // The key and secret go to this host, so it must be Scanii over https.
  if (!/^https:\/\/[a-z0-9-]+\.scanii\.com$/.test(endpoint)) return null
  return { endpoint, key, secret }
}

// ─── Callback link ───────────────────────────────────────────────────────────

export function callbackToken(fileId: string, cfg: ScaniiConfig | null = scaniiConfig()): string {
  if (!cfg) return ''
  return createHmac('sha256', cfg.secret).update(`bq-file-scan:v1:${fileId}`).digest('base64url').slice(0, TOKEN_LENGTH)
}

export function callbackTokenValid(fileId: string, token: string | null | undefined): boolean {
  // base64url only: a multibyte token would make timingSafeEqual throw.
  if (!token || token.length !== TOKEN_LENGTH || !/^[A-Za-z0-9_-]+$/.test(token)) return false
  const want = callbackToken(fileId)
  if (!want) return false
  return timingSafeEqual(Buffer.from(token), Buffer.from(want))
}

/** Where Scanii calls back, or null when it can't reach us (local dev). */
export function callbackUrl(fileId: string, cfg: ScaniiConfig): string | null {
  const base = getAppUrl()
  if (!base.startsWith('https://')) return null
  return `${base}/api/marketplace/file-scan?f=${encodeURIComponent(fileId)}&t=${callbackToken(fileId, cfg)}`
}

// ─── Scanii calls ────────────────────────────────────────────────────────────

function auth(cfg: ScaniiConfig): string {
  return `Basic ${Buffer.from(`${cfg.key}:${cfg.secret}`).toString('base64')}`
}

/** Asks Scanii to fetch and scan a link. Returns the scan id. */
async function startFetch(cfg: ScaniiConfig, link: string, fileId: string): Promise<{ id: string } | { error: string }> {
  const body = new URLSearchParams({ location: link, 'metadata[file_id]': fileId })
  const callback = callbackUrl(fileId, cfg)
  if (callback) body.set('callback', callback)
  try {
    const res = await fetch(`${cfg.endpoint}/v2.2/files/fetch`, {
      method: 'POST',
      headers: { Authorization: auth(cfg), 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (!res.ok) return { error: `Scanii fetch HTTP ${res.status}` }
    const json = (await res.json().catch(() => null)) as { id?: unknown } | null
    const id = typeof json?.id === 'string' ? json.id : null
    if (!id || !/^[A-Za-z0-9_-]{1,128}$/.test(id)) return { error: 'Scanii fetch gave no scan id' }
    return { id }
  } catch (err) {
    return { error: `Scanii fetch failed: ${err instanceof Error ? err.name : 'error'}` }
  }
}

export type ScanResult = { state: 'done'; findings: string[] } | { state: 'pending' } | { state: 'error'; error: string }

/** Reads a scan's result. 404, or no findings list yet, is still pending. */
export async function readResult(cfg: ScaniiConfig, scanId: string): Promise<ScanResult> {
  try {
    const res = await fetch(`${cfg.endpoint}/v2.2/files/${encodeURIComponent(scanId)}`, {
      headers: { Authorization: auth(cfg), Accept: 'application/json' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (res.status === 404) return { state: 'pending' }
    if (!res.ok) return { state: 'error', error: `Scanii result HTTP ${res.status}` }
    const json = (await res.json().catch(() => null)) as { findings?: unknown } | null
    if (!Array.isArray(json?.findings)) return { state: 'pending' }
    return { state: 'done', findings: json.findings.filter((f): f is string => typeof f === 'string').map((f) => f.slice(0, 200)) }
  } catch (err) {
    return { state: 'error', error: `Scanii result failed: ${err instanceof Error ? err.name : 'error'}` }
  }
}

/** The findings that flag a file: all of them but NSFW content tags. */
export function seriousFindings(findings: string[]): string[] {
  return findings.filter((f) => !/nsfw/i.test(f))
}

// ─── Our side ────────────────────────────────────────────────────────────────

export interface ScanFile {
  id: string
  product_id: string
  filename: string
  storage_path: string
  scan_id: string | null
  scan_requested_at: string | null
  scan_attempts: number
}

const FILE_COLUMNS = 'id, product_id, filename, storage_path, scan_id, scan_requested_at, scan_attempts'

/**
 * Sends one file to Scanii. Never throws: a file that couldn't be sent waits
 * for the sweep to ask again in an hour.
 */
export async function requestScan(
  service: Service,
  file: Pick<ScanFile, 'id' | 'product_id' | 'filename' | 'storage_path' | 'scan_attempts'>,
  now: Date = new Date(),
  cfg: ScaniiConfig | null = scaniiConfig()
): Promise<'requested' | 'failed' | 'off'> {
  if (!cfg) return 'off'
  const attempts = file.scan_attempts + 1
  const { data: signed } = await service.storage.from(PRODUCT_FILE_BUCKET).createSignedUrl(file.storage_path, FETCH_LINK_SECONDS)
  const started = signed?.signedUrl ? await startFetch(cfg, signed.signedUrl, file.id) : { error: 'signed link failed' }
  const ok = 'id' in started
  const { error } = await service
    .from('product_files')
    .update({
      scan_id: ok ? started.id : null,
      scan_requested_at: now.toISOString(),
      scan_attempts: attempts,
      scan_error: ok ? null : started.error.slice(0, 300),
    })
    .eq('id', file.id)
    .eq('scan_status', 'not_scanned')
  if (error) {
    console.error(`[file-scan] ${file.id} request bookkeeping failed (${error.code})`)
    return 'failed'
  }
  if (ok) return 'requested'
  console.error(`[file-scan] ${file.id} request failed: ${started.error}`)
  if (attempts >= MAX_SCAN_ATTEMPTS) {
    await alertFile('stuck', file, `Could not send it to the scanner after ${attempts} tries. Last error: ${started.error}`)
  }
  return 'failed'
}

/**
 * Records a finished scan. The row is claimed by its scan id while still
 * not_scanned, so the callback and the sweep record it once and tell once.
 */
export async function applyResult(
  service: Service,
  file: Pick<ScanFile, 'id' | 'product_id' | 'filename'>,
  scanId: string,
  findings: string[],
  now: Date = new Date()
): Promise<'clean' | 'flagged' | 'stale'> {
  const serious = seriousFindings(findings)
  const status = serious.length > 0 ? 'flagged' : 'clean'
  const { data: claimed, error } = await service
    .from('product_files')
    .update({ scan_status: status, scanned_at: now.toISOString(), scan_findings: findings, scan_error: null })
    .eq('id', file.id)
    .eq('scan_status', 'not_scanned')
    .eq('scan_id', scanId)
    .select('id')
  if (error) throw new Error(`file ${file.id}: scan result update failed (${error.code})`)
  if (!claimed || claimed.length === 0) return 'stale'
  if (status === 'flagged') await alertFile('flagged', file, `Findings: ${serious.join(', ')}`)
  return status
}

/** Reads one sent file's result and records it, or asks again after an hour. */
export async function checkFile(
  service: Service,
  cfg: ScaniiConfig,
  file: ScanFile,
  now: Date = new Date()
): Promise<'clean' | 'flagged' | 'stale' | 'pending' | 'retry' | 'stuck' | 'error'> {
  if (!file.scan_id) return 'error'
  const result = await readResult(cfg, file.scan_id)
  if (result.state === 'done') return applyResult(service, file, file.scan_id, result.findings, now)
  if (result.state === 'error') console.error(`[file-scan] ${file.id}: ${result.error}`)

  const sentAt = file.scan_requested_at ? Date.parse(file.scan_requested_at) : 0
  if (now.getTime() - sentAt < RETRY_AFTER_MS) return result.state === 'error' ? 'error' : 'pending'

  // An hour with no answer: drop the scan id so the file is sent again, or
  // after the last try, tell a person.
  const stuck = file.scan_attempts >= MAX_SCAN_ATTEMPTS
  const { data: cleared } = await service
    .from('product_files')
    .update({
      scan_id: null,
      scan_error: stuck ? `No scan result after ${file.scan_attempts} tries` : 'No scan result within an hour',
    })
    .eq('id', file.id)
    .eq('scan_status', 'not_scanned')
    .eq('scan_id', file.scan_id)
    .select('id')
  if (stuck && cleared && cleared.length > 0) {
    await alertFile('stuck', file, `The scanner gave no result after ${file.scan_attempts} tries.`)
  }
  return stuck ? 'stuck' : 'retry'
}

export interface FileScanSummary {
  configured: boolean
  requested: number
  clean: number
  flagged: number
  pending: number
  failed: number
}

/** The cron's part: results first, then files not yet sent. */
export async function runFileScans(service: Service, now: Date = new Date()): Promise<FileScanSummary> {
  const summary: FileScanSummary = { configured: false, requested: 0, clean: 0, flagged: 0, pending: 0, failed: 0 }
  const cfg = scaniiConfig()
  if (!cfg) return summary
  summary.configured = true

  const { data: sent, error: sentErr } = await service
    .from('product_files')
    .select(FILE_COLUMNS)
    .eq('scan_status', 'not_scanned')
    .not('scan_id', 'is', null)
    .lt('scan_requested_at', new Date(now.getTime() - RESULT_AFTER_MS).toISOString())
    .order('scan_requested_at', { ascending: true })
    .limit(SWEEP_BATCH)
  // A database without the Shop tables (production before go-live) reads as
  // an error: nothing to do.
  if (sentErr) return summary
  for (const file of (sent ?? []) as ScanFile[]) {
    try {
      const outcome = await checkFile(service, cfg, file, now)
      if (outcome === 'clean') summary.clean++
      else if (outcome === 'flagged') summary.flagged++
      else if (outcome === 'pending' || outcome === 'retry') summary.pending++
      else if (outcome === 'error' || outcome === 'stuck') summary.failed++
    } catch (err) {
      summary.failed++
      console.error(`[file-scan] ${file.id} check failed:`, err instanceof Error ? err.message : err)
    }
  }

  const { data: waiting, error: waitErr } = await service
    .from('product_files')
    .select(FILE_COLUMNS)
    .eq('scan_status', 'not_scanned')
    .is('scan_id', null)
    .lt('scan_attempts', MAX_SCAN_ATTEMPTS)
    .or(`scan_requested_at.is.null,scan_requested_at.lt.${new Date(now.getTime() - RETRY_AFTER_MS).toISOString()}`)
    .order('scan_requested_at', { ascending: true, nullsFirst: true })
    .limit(SWEEP_BATCH)
  if (waitErr) return summary
  for (const file of (waiting ?? []) as ScanFile[]) {
    const outcome = await requestScan(service, file, now, cfg)
    if (outcome === 'requested') summary.requested++
    else summary.failed++
  }
  return summary
}

async function alertFile(
  kind: FileCheckAlertKind,
  file: Pick<ScanFile, 'id' | 'product_id' | 'filename'>,
  reason: string
): Promise<void> {
  const to = adminNotificationRecipients()
  if (to.length === 0) {
    console.error(`[file-scan] ${file.id} needs a person and there are no admin recipients: ${reason}`)
    return
  }
  await safely('file check alert', () =>
    sendEmail({
      to,
      subject: fileCheckAlertSubject(kind),
      react: FileCheckAlertEmail({ kind, filename: file.filename, fileId: file.id, productId: file.product_id, reason }),
    })
  )
}
