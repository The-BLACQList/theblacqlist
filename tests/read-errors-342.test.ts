import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// Ticket 342: a failed page read is reported (Vercel log + Sentry + the
// listing flow check) instead of quietly showing as an empty part.

const m = vi.hoisted(() => ({ captureMessage: vi.fn() }))
vi.mock('@sentry/nextjs', () => ({ captureMessage: m.captureMessage }))

import {
  collectReadErrors,
  noteReadError,
  resetReadErrorsForTests,
  soft,
} from '@/lib/observability/readErrors'

const UPSTREAM = 'column services.deleted_at does not exist (filter value 555-123-4567)'
let logged: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  vi.clearAllMocks()
  resetReadErrorsForTests()
  logged = vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  logged.mockRestore()
})

describe('noteReadError', () => {
  it('logs and captures a failed read with the part and code only', () => {
    noteReadError('services', { code: '42703', message: UPSTREAM })
    expect(logged).toHaveBeenCalledWith('[read-failed]', 'services', '42703')
    expect(m.captureMessage).toHaveBeenCalledWith('read failed: services', {
      level: 'error',
      fingerprint: ['read-failed', 'services', '42703'],
      tags: { read_part: 'services', read_code: '42703' },
    })
    expect(JSON.stringify([logged.mock.calls, m.captureMessage.mock.calls])).not.toContain('deleted_at')
  })

  it('does nothing when there is no error', () => {
    noteReadError('services', null)
    noteReadError('services', undefined)
    expect(logged).not.toHaveBeenCalled()
    expect(m.captureMessage).not.toHaveBeenCalled()
  })

  it('tells Sentry once per part and code in a window, and logs every time', () => {
    noteReadError('services', { code: '42703' })
    noteReadError('services', { code: '42703' })
    noteReadError('photos', { code: '42703' })
    expect(logged).toHaveBeenCalledTimes(3)
    expect(m.captureMessage).toHaveBeenCalledTimes(2)
  })

  it('never passes on an odd code as text', () => {
    noteReadError('services', { code: 'a code with spaces and an @ sign' })
    expect(logged).toHaveBeenCalledWith('[read-failed]', 'services', 'unknown')
  })
})

describe('soft', () => {
  it('hands back the result unchanged and reports a failed one', async () => {
    const failed = { data: null, error: { code: '42P01', message: UPSTREAM } }
    await expect(soft('videos', Promise.resolve(failed))).resolves.toBe(failed)
    expect(logged).toHaveBeenCalledWith('[read-failed]', 'videos', '42P01')
  })

  it('stays quiet on a good read', async () => {
    const ok = { data: [{ id: 1 }], error: null }
    await expect(soft('videos', Promise.resolve(ok))).resolves.toBe(ok)
    expect(logged).not.toHaveBeenCalled()
  })

  it('reports and re-throws a thrown read', async () => {
    await expect(soft('videos', Promise.reject(new Error(UPSTREAM)))).rejects.toThrow()
    expect(logged).toHaveBeenCalledWith('[read-failed]', 'videos', 'unknown')
  })
})

describe('collectReadErrors', () => {
  it('collects the parts that failed while it ran, once each', async () => {
    const { result, failed } = await collectReadErrors(async () => {
      await soft('services', Promise.resolve({ data: null, error: { code: '42703' } }))
      await soft('services', Promise.resolve({ data: null, error: { code: '42703' } }))
      await soft('photos', Promise.resolve({ data: [], error: null }))
      await Promise.all([soft('faqs', Promise.resolve({ data: null, error: { code: '57014' } }))])
      return 'page'
    })
    expect(result).toBe('page')
    expect(failed).toEqual(['services', 'faqs'])
  })

  it('is empty when nothing failed, and does not see failures outside its run', async () => {
    noteReadError('outside', { code: '42703' })
    const { failed } = await collectReadErrors(async () => {
      await soft('photos', Promise.resolve({ data: [], error: null }))
    })
    expect(failed).toEqual([])
  })
})

describe('the listing page loader reports every read', () => {
  // Each .from( / .rpc( in entityPage.ts sits inside soft(...), except the
  // related-listings builder (wrapped where it is awaited) and loadLocations
  // (its errors are thrown and reported by the caller's catch).
  const src = readFileSync(join(process.cwd(), 'lib/listings/entityPage.ts'), 'utf8')
  const lines = src.split('\n')
  const start = lines.findIndex((l) => l.startsWith('export async function getEntityPageFromDB'))
  const end = lines.findIndex((l, i) => i > start && l === '}')

  it('wraps each read in soft()', () => {
    expect(start).toBeGreaterThan(-1)
    const bare: string[] = []
    for (let i = start; i < end; i++) {
      const line = lines[i] ?? ''
      if (!/(?<!Array)\.(from|rpc)\(/.test(line)) continue
      if (line.includes('soft(')) continue
      // The client sits on its own line above the chain, or on this one.
      const clientAt = /^\s*\.(from|rpc)\(/.test(line) ? i - 1 : i
      const before = (lines[clientAt - 1] ?? '').trim()
      if (/^'[a-z_]+',$/.test(before)) continue
      if (before === 'const relatedBase = () =>') continue
      bare.push(`${i + 1}: ${line.trim()}`)
    }
    expect(bare).toEqual([])
  })

  it('reports a failed locations read', () => {
    expect(src).toContain("noteReadError('locations', err)")
  })

  it('awaits the related builder through soft()', () => {
    expect(src).toContain("soft('related_local', relatedLocalQuery)")
    expect(src).toContain("soft('related_anywhere', relatedBase())")
  })
})
