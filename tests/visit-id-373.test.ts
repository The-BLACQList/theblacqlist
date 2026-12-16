// Ticket 373: anonymous visit id on page visits (friction review D6).
// Privacy review: docs/blacqlist/compliance/visit-id-review.md
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

import { isVisitId, visitPath } from '@/lib/analytics/visitPath'

const h = vi.hoisted(() => ({
  tracked: [] as Record<string, unknown>[],
  userLookups: 0,
}))

vi.mock('@/lib/security/rate-limit', () => ({
  checkRateLimit: async () => true,
  getClientIp: () => '203.0.113.9',
}))
vi.mock('@/lib/analytics/server', () => ({
  trackServerEvent: (input: Record<string, unknown>) => h.tracked.push(input),
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => {
    h.userLookups++
    return { auth: { getUser: async () => ({ data: { user: { id: 'user-1' } } }) } }
  },
}))

const { POST } = await import('@/app/api/analytics/event/route')

const SID = '3f2b8c1e-9a4d-4c2b-8e1f-0a9b8c7d6e5f'

function post(body: unknown) {
  return POST(
    new NextRequest('http://localhost/api/analytics/event', {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { 'content-type': 'application/json' },
    })
  )
}

describe('visitPath', () => {
  it('keeps a public path and drops the query and hash', () => {
    expect(visitPath('/')).toBe('/')
    expect(visitPath('/search?q=hair+braiding')).toBe('/search')
    expect(visitPath('/atlanta/business/glow-salon#write-review')).toBe('/atlanta/business/glow-salon')
    expect(visitPath('/for-business/')).toBe('/for-business')
  })

  it('cuts private areas to their first part', () => {
    expect(visitPath('/dashboard/pages/abc-123/edit')).toBe('/dashboard')
    expect(visitPath('/account/saved')).toBe('/account')
    expect(visitPath('/admin/claims/42')).toBe('/admin')
    expect(visitPath('/auth/callback?code=secret')).toBe('/auth')
    expect(visitPath('/add-business/finish/abc-123')).toBe('/add-business/finish')
  })

  it('drops anything that is not a site path or looks like an email or phone', () => {
    expect(visitPath(undefined)).toBeNull()
    expect(visitPath(42)).toBeNull()
    expect(visitPath('https://evil.example/x')).toBeNull()
    expect(visitPath('//evil.example/x')).toBeNull()
    expect(visitPath('/search/me@example.com')).toBeNull()
    expect(visitPath('/x/me%40example.com')).toBeNull()
    expect(visitPath('/x/404-555-1234')).toBeNull()
  })

  it('caps the length', () => {
    expect(visitPath(`/${'a'.repeat(500)}`)).toHaveLength(200)
  })
})

describe('isVisitId', () => {
  it('accepts only a random UUID', () => {
    expect(isVisitId(SID)).toBe(true)
    expect(isVisitId('')).toBe(false)
    expect(isVisitId('user-1')).toBe(false)
    expect(isVisitId(null)).toBe(false)
  })
})

describe('POST /api/analytics/event, page_visit', () => {
  beforeEach(() => {
    h.tracked = []
    h.userLookups = 0
  })

  it('keeps only the visit id and the cleaned path: no account, no entity, no extra properties', async () => {
    const res = await post({
      event_name: 'page_visit',
      session_id: SID,
      entity_id: 'x',
      properties: { path: '/dashboard/pages/abc?tab=1', email: 'a@b.co' },
    })
    expect(res.status).toBe(200)
    expect(h.tracked).toEqual([{ event_name: 'page_visit', session_id: SID, properties: { path: '/dashboard' } }])
    expect(h.userLookups).toBe(0)
  })

  it('drops a visit with no usable id or path, quietly', async () => {
    await post({ event_name: 'page_visit', session_id: '', properties: { path: '/' } })
    await post({ event_name: 'page_visit', session_id: SID, properties: { path: 'https://x.y' } })
    await post({ event_name: 'page_visit', session_id: SID })
    expect(h.tracked).toEqual([])
  })

  it('leaves other events as they were (user id still attached)', async () => {
    await post({ event_name: 'share_initiated', session_id: SID, entity_id: 'l1', entity_type: 'listing' })
    expect(h.tracked[0]).toMatchObject({ event_name: 'share_initiated', user_id: 'user-1', session_id: SID })
  })
})
