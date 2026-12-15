// =============================================================================
// Ticket 368: the hourly notify cron runs the alert job, then the weekly job
// with the same service client. A weekly failure still lets the alerts land,
// and either failure makes the run a 500 so the cron logs show it.
// =============================================================================

import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn(), createServiceClient: vi.fn() }))
vi.mock('@/lib/notify/notifyJob', () => ({ runNotifyJob: vi.fn() }))
vi.mock('@/lib/notify/weeklyJob', () => ({ runWeeklyJob: vi.fn() }))

import { GET } from '@/app/api/cron/notify/route'
import { runNotifyJob } from '@/lib/notify/notifyJob'
import { runWeeklyJob } from '@/lib/notify/weeklyJob'
import { createServiceClient } from '@/lib/supabase/server'

const service = { tag: 'service' }
const call = () =>
  GET(new NextRequest('http://localhost/api/cron/notify', { headers: { authorization: 'Bearer cron-test' } }))
const alerts = { due: 1, sent: 1, failed: 0 }
const weekly = { due: 2, sent: 2, held: 0, thin: 0, noPage: 0, noEmail: 0, failed: 0 }

beforeEach(() => {
  vi.stubEnv('CRON_SECRET', 'cron-test')
  vi.stubEnv('FEATURE_HABITS', 'true')
  vi.mocked(createServiceClient).mockReturnValue(service as never)
  vi.mocked(runNotifyJob).mockReset().mockResolvedValue(alerts as never)
  vi.mocked(runWeeklyJob).mockReset().mockResolvedValue(weekly as never)
})
afterEach(() => vi.unstubAllEnvs())

describe('GET /api/cron/notify', () => {
  it('runs both jobs with one service client and reports both', async () => {
    const res = await call()
    expect(res.status).toBe(200)
    expect(vi.mocked(runNotifyJob).mock.calls[0]![0]).toBe(service)
    expect(vi.mocked(runWeeklyJob).mock.calls[0]![0]).toBe(service)
    const body = await res.json()
    expect(body).toMatchObject({ sent: 1, weekly: { sent: 2 } })
  })

  it('a weekly failure is a 500, after the alerts ran', async () => {
    vi.mocked(runWeeklyJob).mockRejectedValue(new Error('boom'))
    const res = await call()
    expect(res.status).toBe(500)
    expect(runNotifyJob).toHaveBeenCalled()
    expect((await res.json()).weekly).toEqual({ failed: 1, error: 'boom' })
  })

  it('a failed weekly send is a 500 too', async () => {
    vi.mocked(runWeeklyJob).mockResolvedValue({ ...weekly, failed: 1 } as never)
    expect((await call()).status).toBe(500)
  })

  it('runs nothing with the flag off', async () => {
    vi.stubEnv('FEATURE_HABITS', '')
    const res = await call()
    expect(res.status).toBe(200)
    expect(runNotifyJob).not.toHaveBeenCalled()
    expect(runWeeklyJob).not.toHaveBeenCalled()
  })
})
