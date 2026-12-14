// Digital file scan (Scanii). The SQL side is tests/migrations/file-scan.test.ts.
//   * Config: no keys, no scan; the key goes to a scanii.com https host only.
//   * The callback link carries an HMAC of the file id; a bad or odd token is
//     a no, never a throw.
//   * A request stores the scan id, or counts a failed try and tells a person
//     on the 5th.
//   * A result is recorded once: clean, or flagged and told. NSFW tags alone
//     are clean.
//   * A scan with no answer in an hour is sent again, and after 5 tries a
//     person is told.
//   * The callback route checks its token and reads the result itself.

import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeService, type FakeQuery } from './helpers/fakeService'

const h = vi.hoisted(() => ({
  sendEmail: vi.fn(async (_m: { to: string | string[]; subject: string }) => ({ ok: true })),
  admins: vi.fn(() => ['ops@example.com']),
  service: null as unknown,
}))

vi.mock('server-only', () => ({}))
vi.mock('@/lib/email/resend', () => ({ sendEmail: h.sendEmail }))
vi.mock('@/lib/email/adminRecipients', () => ({ adminNotificationRecipients: h.admins }))
vi.mock('@/lib/supabase/server', () => ({ createServiceClient: () => h.service }))

import {
  MAX_SCAN_ATTEMPTS,
  applyResult,
  callbackToken,
  callbackTokenValid,
  checkFile,
  requestScan,
  runFileScans,
  scaniiConfig,
  seriousFindings,
  type ScanFile,
} from '@/lib/marketplace/fileScan'
import { POST } from '@/app/api/marketplace/file-scan/route'

const FILE_ID = '66666666-6666-4666-8666-666666666666'
const PRODUCT_ID = '77777777-7777-4777-8777-777777777777'
const NOW = new Date('2026-12-14T15:00:00Z')
const CFG = { endpoint: 'https://api-us1.scanii.com', key: 'k', secret: 's'.repeat(32) }

const file = (over: Partial<ScanFile> = {}): ScanFile => ({
  id: FILE_ID,
  product_id: PRODUCT_ID,
  filename: 'beats.zip',
  storage_path: `products/${PRODUCT_ID}/x.zip`,
  scan_id: null,
  scan_requested_at: null,
  scan_attempts: 0,
  ...over,
})

const fetchMock = vi.fn()
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

function world(answer?: (q: FakeQuery) => { data?: unknown } | undefined) {
  const f = fakeService({ answer })
  const signed = vi.fn(async () => ({ data: { signedUrl: 'https://storage.example.com/signed?token=x' } }))
  const client = { ...f.client, storage: { from: () => ({ createSignedUrl: signed }) } }
  return { ...f, client, signed }
}
const updates = (w: ReturnType<typeof world>) => w.queries.filter((q) => q.table === 'product_files' && q.op === 'update')

beforeEach(() => {
  vi.clearAllMocks()
  h.admins.mockReturnValue(['ops@example.com'])
  vi.stubGlobal('fetch', fetchMock)
  vi.stubEnv('SCANII_KEY', CFG.key)
  vi.stubEnv('SCANII_SECRET', CFG.secret)
  vi.stubEnv('SCANII_ENDPOINT', '')
  vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://shop.example.com')
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('config and callback token', () => {
  it('is off without both keys, and sends keys to scanii.com over https only', () => {
    expect(scaniiConfig()).toEqual(CFG)
    vi.stubEnv('SCANII_SECRET', '')
    expect(scaniiConfig()).toBeNull()
    vi.stubEnv('SCANII_SECRET', CFG.secret)
    vi.stubEnv('SCANII_ENDPOINT', 'https://api-eu1.scanii.com/')
    expect(scaniiConfig()?.endpoint).toBe('https://api-eu1.scanii.com')
    vi.stubEnv('SCANII_ENDPOINT', 'https://evil.example.com')
    expect(scaniiConfig()).toBeNull()
    vi.stubEnv('SCANII_ENDPOINT', 'http://api-us1.scanii.com')
    expect(scaniiConfig()).toBeNull()
  })

  it('accepts its own token and says no to anything else without throwing', () => {
    const t = callbackToken(FILE_ID)
    expect(t).toHaveLength(32)
    expect(callbackTokenValid(FILE_ID, t)).toBe(true)
    expect(callbackTokenValid('88888888-8888-4888-8888-888888888888', t)).toBe(false)
    expect(callbackTokenValid(FILE_ID, null)).toBe(false)
    expect(callbackTokenValid(FILE_ID, 'é'.repeat(32))).toBe(false)
    vi.stubEnv('SCANII_KEY', '')
    expect(callbackTokenValid(FILE_ID, t)).toBe(false)
  })

  it('ignores NSFW tags and keeps the rest', () => {
    expect(seriousFindings(['content.en.language.nsfw.0', 'content.image.nsfw.nudity'])).toEqual([])
    expect(seriousFindings(['av.win.trojan.agent-948155', 'content.image.nsfw.nudity'])).toEqual(['av.win.trojan.agent-948155'])
  })
})

describe('requestScan', () => {
  it('asks Scanii to fetch a signed link and stores the scan id', async () => {
    fetchMock.mockResolvedValueOnce(json(202, { id: 'scan123' }))
    const w = world()
    expect(await requestScan(w.client as never, file(), NOW)).toBe('requested')

    expect(w.signed).toHaveBeenCalledWith(file().storage_path, 3600)
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe('https://api-us1.scanii.com/v2.2/files/fetch')
    expect(init.method).toBe('POST')
    expect(init.headers.Authorization).toBe(`Basic ${Buffer.from(`k:${CFG.secret}`).toString('base64')}`)
    const body = new URLSearchParams(init.body.toString())
    expect(body.get('location')).toBe('https://storage.example.com/signed?token=x')
    expect(body.get('metadata[file_id]')).toBe(FILE_ID)
    expect(body.get('callback')).toBe(
      `https://shop.example.com/api/marketplace/file-scan?f=${FILE_ID}&t=${callbackToken(FILE_ID)}`
    )

    const [u] = updates(w)
    expect(u!.values).toEqual({ scan_id: 'scan123', scan_requested_at: NOW.toISOString(), scan_attempts: 1, scan_error: null })
    expect(u!.filters).toContainEqual(['eq', 'scan_status', 'not_scanned'])
  })

  it('sends no callback when the site is not on https', async () => {
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'http://localhost:3000')
    fetchMock.mockResolvedValueOnce(json(202, { id: 'scan123' }))
    await requestScan(world().client as never, file(), NOW)
    expect(new URLSearchParams(fetchMock.mock.calls[0]![1].body.toString()).has('callback')).toBe(false)
  })

  it('counts a failed try, and tells a person on the last one', async () => {
    fetchMock.mockResolvedValue(json(500, {}))
    const w = world()
    expect(await requestScan(w.client as never, file({ scan_attempts: 1 }), NOW)).toBe('failed')
    expect(updates(w)[0]!.values).toMatchObject({ scan_id: null, scan_attempts: 2, scan_error: 'Scanii fetch HTTP 500' })
    expect(h.sendEmail).not.toHaveBeenCalled()

    await requestScan(w.client as never, file({ scan_attempts: MAX_SCAN_ATTEMPTS - 1 }), NOW)
    expect(h.sendEmail).toHaveBeenCalledTimes(1)
    expect(h.sendEmail.mock.calls[0]![0].subject).toBe('A Download File Could Not Be Checked')
  })

  it('does nothing without keys', async () => {
    vi.stubEnv('SCANII_KEY', '')
    const w = world()
    expect(await requestScan(w.client as never, file(), NOW)).toBe('off')
    expect(fetchMock).not.toHaveBeenCalled()
    expect(w.queries).toEqual([])
  })
})

describe('applyResult', () => {
  const claimed = (yes: boolean) => () => ({ data: yes ? [{ id: FILE_ID }] : [] })

  it('marks a file with no findings clean, claimed by its scan id', async () => {
    const w = world(claimed(true))
    expect(await applyResult(w.client as never, file(), 'scan123', [], NOW)).toBe('clean')
    const [u] = updates(w)
    expect(u!.values).toEqual({ scan_status: 'clean', scanned_at: NOW.toISOString(), scan_findings: [], scan_error: null })
    expect(u!.filters).toContainEqual(['eq', 'scan_id', 'scan123'])
    expect(u!.filters).toContainEqual(['eq', 'scan_status', 'not_scanned'])
    expect(h.sendEmail).not.toHaveBeenCalled()
  })

  it('counts NSFW tags alone as clean', async () => {
    const w = world(claimed(true))
    expect(await applyResult(w.client as never, file(), 'scan123', ['content.image.nsfw.nudity'], NOW)).toBe('clean')
  })

  it('flags malware and tells a person once', async () => {
    const w = world(claimed(true))
    expect(await applyResult(w.client as never, file(), 'scan123', ['av.win.trojan.agent-948155'], NOW)).toBe('flagged')
    expect(updates(w)[0]!.values).toMatchObject({ scan_status: 'flagged', scan_findings: ['av.win.trojan.agent-948155'] })
    expect(h.sendEmail).toHaveBeenCalledTimes(1)
    expect(h.sendEmail.mock.calls[0]![0].subject).toBe('A Download File Did Not Pass the Safety Check')
    expect(JSON.stringify(h.sendEmail.mock.calls[0]![0])).toContain('av.win.trojan.agent-948155')

    // The callback and the sweep both saw it: the second finds it claimed.
    const again = world(claimed(false))
    expect(await applyResult(again.client as never, file(), 'scan123', ['av.win.trojan.agent-948155'], NOW)).toBe('stale')
    expect(h.sendEmail).toHaveBeenCalledTimes(1)
  })
})

describe('checkFile', () => {
  const sent = (minutesAgo: number, attempts = 1) =>
    file({ scan_id: 'scan123', scan_attempts: attempts, scan_requested_at: new Date(NOW.getTime() - minutesAgo * 60_000).toISOString() })

  it('reads the result by scan id and records it', async () => {
    fetchMock.mockResolvedValueOnce(json(200, { id: 'scan123', findings: [] }))
    const w = world(() => ({ data: [{ id: FILE_ID }] }))
    expect(await checkFile(w.client as never, CFG, sent(5), NOW)).toBe('clean')
    expect(fetchMock.mock.calls[0]![0]).toBe('https://api-us1.scanii.com/v2.2/files/scan123')
  })

  it('waits on a scan under an hour old', async () => {
    fetchMock.mockResolvedValueOnce(json(404, {}))
    const w = world()
    expect(await checkFile(w.client as never, CFG, sent(30), NOW)).toBe('pending')
    expect(updates(w)).toEqual([])
  })

  it('sends again after an hour with no answer, and tells a person after the last try', async () => {
    fetchMock.mockResolvedValue(json(404, {}))
    const w = world(() => ({ data: [{ id: FILE_ID }] }))
    expect(await checkFile(w.client as never, CFG, sent(61), NOW)).toBe('retry')
    expect(updates(w)[0]!.values).toMatchObject({ scan_id: null })
    expect(h.sendEmail).not.toHaveBeenCalled()

    expect(await checkFile(w.client as never, CFG, sent(61, MAX_SCAN_ATTEMPTS), NOW)).toBe('stuck')
    expect(h.sendEmail).toHaveBeenCalledTimes(1)
  })
})

describe('runFileScans', () => {
  it('does nothing without keys', async () => {
    vi.stubEnv('SCANII_SECRET', '')
    const w = world()
    expect(await runFileScans(w.client as never, NOW)).toMatchObject({ configured: false, requested: 0 })
    expect(w.queries).toEqual([])
  })

  it('reads results, then sends files not yet sent', async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('/v2.2/files/fetch') ? json(202, { id: 'new1' }) : json(200, { id: 'old1', findings: [] })
    )
    const w = world((q) => {
      if (q.op === 'update') return { data: [{ id: FILE_ID }] }
      const waiting = q.filters.some((f) => f[0] === 'is' && f[1] === 'scan_id')
      return { data: [waiting ? file({ id: 'f-new' }) : file({ id: 'f-old', scan_id: 'old1', scan_requested_at: NOW.toISOString() })] }
    })
    expect(await runFileScans(w.client as never, NOW)).toEqual({
      configured: true,
      requested: 1,
      clean: 1,
      flagged: 0,
      pending: 0,
      failed: 0,
    })
  })

  it('leaves a database without the Shop tables alone', async () => {
    const w = world(() => ({ error: { code: '42P01' } }) as never)
    expect(await runFileScans(w.client as never, NOW)).toMatchObject({ configured: true, requested: 0, failed: 0 })
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('callback route', () => {
  const call = (token: string | null, f = FILE_ID) =>
    POST(
      new NextRequest(`https://shop.example.com/api/marketplace/file-scan?f=${f}${token ? `&t=${token}` : ''}`, {
        method: 'POST',
        body: JSON.stringify({ id: 'forged', findings: [] }),
      })
    )

  it('says 404 to a bad token and reads nothing', async () => {
    const w = world()
    h.service = w.client
    expect((await call('x'.repeat(32))).status).toBe(404)
    expect((await call(null)).status).toBe(404)
    expect((await call(callbackToken(FILE_ID), 'not-a-uuid')).status).toBe(404)
    expect(w.queries).toEqual([])
  })

  it('reads the result by the stored scan id, not the body', async () => {
    fetchMock.mockResolvedValueOnce(json(200, { id: 'scan123', findings: ['av.win.trojan.x'] }))
    const w = world((q) =>
      q.op === 'update'
        ? { data: [{ id: FILE_ID }] }
        : { data: { id: FILE_ID, product_id: PRODUCT_ID, filename: 'beats.zip', scan_id: 'scan123', scan_status: 'not_scanned' } }
    )
    h.service = w.client
    const res = await call(callbackToken(FILE_ID))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, state: 'flagged' })
    expect(fetchMock.mock.calls[0]![0]).toBe('https://api-us1.scanii.com/v2.2/files/scan123')
  })

  it('leaves a file already decided alone', async () => {
    const w = world(() => ({ data: { id: FILE_ID, product_id: PRODUCT_ID, filename: 'b.zip', scan_id: 's', scan_status: 'clean' } }))
    h.service = w.client
    expect(await (await call(callbackToken(FILE_ID))).json()).toEqual({ ok: true })
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
