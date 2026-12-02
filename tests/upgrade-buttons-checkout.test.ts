// =============================================================================
// Ticket 307: the paid plan buttons reach checkout for signed-in owners
// =============================================================================
// The Starter, Growth and Premium buttons on /pricing and /for-business used to
// link to /sign-in?next=/dashboard/upgrade. proxy.ts sends anyone already signed
// in away from /sign-in to /account and drops `next`, so an owner who clicked
// Upgrade landed on their account page, never on checkout. The buttons now link
// to /dashboard/upgrade and let proxy.ts send signed-out visitors through sign-in.

import { describe, expect, it, vi, beforeEach } from 'vitest'

const { getUser } = vi.hoisted(() => ({ getUser: vi.fn() }))

vi.mock('@supabase/ssr', () => ({
  createServerClient: vi.fn(() => ({ auth: { getUser } })),
}))

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { NextRequest } from 'next/server'
import { proxy } from '@/proxy'
import { PAID_PLAN_HREF } from '@/app/(public)/pricing/PricingPlans'

function request(p: string) {
  return new NextRequest(new URL(`https://theblacqlist.com${p}`))
}

function location(res: Response): URL | null {
  const l = res.headers.get('location')
  return l ? new URL(l) : null
}

beforeEach(() => {
  getUser.mockReset()
  getUser.mockResolvedValue({ data: { user: null } })
  delete process.env.COMING_SOON_MODE
})

describe('paid plan buttons', () => {
  it('link straight to the upgrade page', () => {
    expect(PAID_PLAN_HREF).toBe('/dashboard/upgrade')
  })

  it('never link through /sign-in', () => {
    const src = readFileSync(
      path.join(process.cwd(), 'app/(public)/pricing/PricingPlans.tsx'),
      'utf8'
    )
    expect(src).not.toContain("'/sign-in?next=/dashboard/upgrade'")
  })
})

describe('proxy.ts on the upgrade path', () => {
  it('sends a signed-out visitor to sign-in, then back to the upgrade page', async () => {
    const to = location(await proxy(request('/dashboard/upgrade')))
    expect(to?.pathname).toBe('/sign-in')
    expect(to?.searchParams.get('next')).toBe('/dashboard/upgrade')
  })

  it('lets a signed-in owner through to the upgrade page', async () => {
    getUser.mockResolvedValue({ data: { user: { id: 'owner-1' } } })
    const res = await proxy(request('/dashboard/upgrade'))
    expect(location(res)).toBeNull()
  })

  it('still bounces a signed-in visitor off /sign-in to /account (why the old link failed)', async () => {
    getUser.mockResolvedValue({ data: { user: { id: 'owner-1' } } })
    const to = location(await proxy(request('/sign-in?next=/dashboard/upgrade')))
    expect(to?.pathname).toBe('/account')
  })
})
