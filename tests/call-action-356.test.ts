import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ captureException: vi.fn() }))
vi.mock('@sentry/nextjs', () => ({ captureException: m.captureException }))

import { CONNECTION_LOST, SOMETHING_WRONG, callAction, isConnectionDrop } from '@/lib/net/callAction'

beforeEach(() => m.captureException.mockReset())

describe('isConnectionDrop (356)', () => {
  it.each(['Load failed', 'Failed to fetch', 'NetworkError when attempting to fetch resource.'])(
    'a TypeError "%s" is a dropped connection',
    (msg) => expect(isConnectionDrop(new TypeError(msg))).toBe(true)
  )

  it('a bug is not', () => {
    expect(isConnectionDrop(new TypeError("Cannot read properties of undefined (reading 'id')"))).toBe(false)
    expect(isConnectionDrop(new Error('Load failed'))).toBe(false)
    expect(isConnectionDrop('Load failed')).toBe(false)
    expect(isConnectionDrop(null)).toBe(false)
  })
})

describe('callAction (356)', () => {
  it('passes the result through', async () => {
    await expect(callAction(async () => ({ ok: true, n: 1 }))).resolves.toEqual({
      ok: true,
      value: { ok: true, n: 1 },
    })
    expect(m.captureException).not.toHaveBeenCalled()
  })

  it('a dropped connection becomes the connection message and is not reported', async () => {
    const got = await callAction(() => Promise.reject(new TypeError('Load failed')))
    expect(got).toEqual({ ok: false, message: CONNECTION_LOST })
    expect(m.captureException).not.toHaveBeenCalled()
  })

  it('anything else becomes the general message and is reported', async () => {
    const err = new Error('boom')
    const got = await callAction(() => Promise.reject(err))
    expect(got).toEqual({ ok: false, message: SOMETHING_WRONG })
    expect(m.captureException).toHaveBeenCalledWith(err)
  })

  it('the connection message names the site the house way', () => {
    expect(CONNECTION_LOST).toContain('The BLACQList')
  })
})

describe('add-business never awaits a server action bare (356)', () => {
  const dir = path.resolve(__dirname, '../app/add-business')
  const files = (readdirSync(dir, { recursive: true }) as string[])
    .filter((f) => f.endsWith('.tsx'))
    .map((f) => path.join(dir, f))

  it('every awaited *Action( call goes through callAction', () => {
    const bare: string[] = []
    for (const f of files) {
      const lines = readFileSync(f, 'utf8').split('\n')
      lines.forEach((line, i) => {
        if (/await\s+(?!callAction\()\w+Action\(/.test(line)) bare.push(`${path.relative(dir, f)}:${i + 1}`)
      })
    }
    expect(bare).toEqual([])
  })

  it('the three calls are wrapped', () => {
    const all = files.map((f) => readFileSync(f, 'utf8')).join('\n')
    for (const name of ['createListingAction', 'readSiteAction', 'importSitePhotosAction']) {
      expect(all).toMatch(new RegExp(`callAction\\(\\(\\) =>\\s*\\n?\\s*${name}\\(`))
    }
  })
})

describe('the app error page (356)', () => {
  const src = readFileSync(path.resolve(__dirname, '../app/error.tsx'), 'utf8')

  it('offers Try Again and Go Home and reports real errors only', () => {
    expect(src).toContain("'use client'")
    expect(src).toContain('Try Again')
    expect(src).toContain('Go Home')
    expect(src).toMatch(/if \(!dropped\) Sentry\.captureException\(error\)/)
    expect(src).toContain('retry()')
  })
})
