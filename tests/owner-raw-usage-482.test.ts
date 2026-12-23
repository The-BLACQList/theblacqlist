// Ticket 482: page owners see totals, never raw usage rows. The counts skip the
// database's access rules, so the ownership check in each caller is what keeps
// one owner out of another's numbers.
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'

const calls = vi.hoisted(() => [] as string[])
vi.mock('@/lib/supabase/server', () => ({
  createServiceClient: () => {
    const q: Record<string, unknown> = {}
    for (const m of ['from', 'select', 'eq']) {
      q[m] = (...a: unknown[]) => {
        calls.push(`${m}(${a.map((v) => JSON.stringify(v)).join(',')})`)
        return q
      }
    }
    return q
  },
}))

import { countListingEvents } from '@/lib/analytics/listingEvents'

const read = (p: string) => readFileSync(p, 'utf8')

describe('countListingEvents', () => {
  it('asks for a count with no rows, for one page', () => {
    countListingEvents('p1')
    expect(calls).toEqual([
      'from("analytics_events")',
      'select("id",{"count":"exact","head":true})',
      'eq("entity_type","listing")',
      'eq("entity_id","p1")',
    ])
  })
})

describe('owner features', () => {
  it('never read analytics_events directly', () => {
    for (const p of [
      'app/dashboard/page.tsx',
      'app/dashboard/pages/[entityId]/analytics/page.tsx',
      'lib/dashboard/homeData.ts',
      'lib/analytics/pageCounts.ts',
      'lib/account/refresh/ownerData.ts',
      'lib/ai/context.ts',
    ]) {
      expect(read(p), p).not.toContain("from('analytics_events')")
    }
  })

  it('check ownership before the count runs', () => {
    const before = (p: string, check: string, count: string) => {
      const src = read(p)
      expect(src.indexOf(check), `${p}: ${check}`).toBeGreaterThan(-1)
      expect(src.indexOf(check), p).toBeLessThan(src.lastIndexOf(count))
    }
    before('app/dashboard/pages/[entityId]/analytics/page.tsx', ".eq('owner_user_id', owner.user.id)", 'countListingEvents(')
    before('app/dashboard/page.tsx', ".eq('owner_user_id'", 'hasOwnerShared(')
    before('lib/account/refresh/ownerData.ts', ".eq('owner_user_id', userId)", 'loadWeekVsLast(')
    before('lib/ai/requestSuggestion.ts', 'owner_user_id', 'loadGenerateContext(')
  })
})
