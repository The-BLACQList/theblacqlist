// =============================================================================
// Ticket 485: the source behind each claim and new page
// =============================================================================
// Pinned here:
//   - a claim or page row carries the cookie's tags, or 'none' without one;
//   - a problem saving it is logged and never thrown;
//   - the weekly report counts by week, kind and tags, leaves testers and the
//     team out, and keeps 'none' and 'unknown' apart;
//   - nothing but counts comes out: no ids.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ jar: new Map<string, string>(), noScope: false }))
vi.mock('next/headers', () => ({
  cookies: async () => {
    if (h.noScope) throw new Error('outside a request')
    return { get: (n: string) => (h.jar.has(n) ? { name: n, value: h.jar.get(n)! } : undefined) }
  },
}))

import { FIRST_TOUCH_COOKIE, encodeFirstTouch } from '@/lib/analytics/first-touch'
import { recordSource } from '@/lib/analytics/recordSource'
import {
  buildClaimSources,
  claimSourcesCsv,
  claimSourcesSummary,
  type SourceRow,
} from '@/lib/ops/claimSources'

function fakeService(error: { code: string; message: string } | null = null) {
  const inserts: { table: string; row: unknown }[] = []
  return {
    inserts,
    from: (table: string) => ({
      insert: async (row: unknown) => {
        inserts.push({ table, row })
        return { error }
      },
    }),
  }
}

let logged: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  h.jar.clear()
  h.noScope = false
  logged = vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => logged.mockRestore())

describe('recordSource', () => {
  it('saves the tags from the first visit with the claim', async () => {
    h.jar.set(
      FIRST_TOUCH_COOKIE,
      encodeFirstTouch({
        utm_source: 'instagram',
        utm_medium: 'social',
        utm_campaign: 'always-on',
        utm_content: 'owner-story-03',
        referrer: 'l.instagram.com',
      })
    )
    const s = fakeService()
    await recordSource(s, { claim_id: 'c1' })
    expect(s.inserts).toEqual([
      {
        table: 'acquisition_sources',
        row: {
          claim_id: 'c1',
          utm_source: 'instagram',
          utm_medium: 'social',
          utm_campaign: 'always-on',
          utm_content: 'owner-story-03',
          referrer_host: 'l.instagram.com',
        },
      },
    ])
  })

  it("saves 'none' with no cookie, and keeps the sending site when there is one", async () => {
    const s = fakeService()
    await recordSource(s, { listing_id: 'l1' })
    h.jar.set(FIRST_TOUCH_COOKIE, encodeFirstTouch({ referrer: 'google.com' }))
    await recordSource(s, { listing_id: 'l2' })
    expect(s.inserts.map((i) => i.row)).toEqual([
      expect.objectContaining({ listing_id: 'l1', utm_source: 'none', referrer_host: null }),
      expect.objectContaining({ listing_id: 'l2', utm_source: 'none', referrer_host: 'google.com' }),
    ])
  })

  it('never throws: a missing table or no request is logged', async () => {
    await expect(
      recordSource(fakeService({ code: '42P01', message: 'no table' }), { claim_id: 'c1' })
    ).resolves.toBeUndefined()
    h.noScope = true
    await expect(recordSource(fakeService(), { claim_id: 'c1' })).resolves.toBeUndefined()
    expect(logged).toHaveBeenCalledTimes(2)
  })
})

describe('the weekly report', () => {
  const weeks = [new Date('2027-01-11T00:00:00Z'), new Date('2027-01-18T00:00:00Z')]
  const src = (over: Partial<SourceRow>): SourceRow => ({
    claim_id: null,
    listing_id: null,
    utm_source: 'none',
    utm_campaign: null,
    utm_content: null,
    referrer_host: null,
    ...over,
  })
  const claim = (id: string, created_at: string, user_id = 'u1') => ({ id, user_id, created_at })
  const ig = { utm_source: 'instagram', utm_campaign: 'always-on', utm_content: 'story-1' }

  const report = buildClaimSources(
    {
      claims: [
        claim('c1', '2027-01-11T00:00:00Z'),
        claim('c2', '2027-01-17T23:59:59Z'),
        claim('c3', '2027-01-18T00:00:00Z'),
        claim('c4', '2027-01-12T10:00:00Z'),
        claim('c5', '2027-01-12T10:00:00Z', 'tester'),
        claim('c6', '2027-01-25T00:00:00Z'), // this week, not finished
        claim('c7', '2027-01-13T10:00:00Z'),
      ],
      pages: [{ id: 'l1', user_id: 'u2', created_at: '2027-01-19T12:00:00Z' }],
      sources: [
        src({ claim_id: 'c1', ...ig }),
        src({ claim_id: 'c2', ...ig }),
        src({ claim_id: 'c3', ...ig }),
        src({ claim_id: 'c4', referrer_host: 'google.com' }),
        src({ claim_id: 'c5', ...ig }),
        src({ claim_id: 'c6', ...ig }),
        src({ listing_id: 'l1' }),
      ],
      excludedUserIds: new Set(['tester']),
    },
    weeks
  )

  it('counts by week, kind and tags, without testers or the unfinished week', () => {
    expect(claimSourcesCsv(report.rows)).toBe(
      [
        'week,kind,utm_source,utm_campaign,utm_content,count',
        '2027-01-11,claim,instagram,always-on,story-1,2',
        '2027-01-11,claim,none,,,1',
        '2027-01-11,claim,unknown,,,1',
        '2027-01-18,claim,instagram,always-on,story-1,1',
        '2027-01-18,new_page,none,,,1',
        '',
      ].join('\n')
    )
  })

  it("splits 'none' by the site that sent them", () => {
    expect(report.noneByHost).toEqual([
      { kind: 'claim', host: 'google.com', count: 1 },
      { kind: 'new_page', host: '(direct)', count: 1 },
    ])
  })

  it('says it in plain lines, with no ids', () => {
    const text = claimSourcesSummary(report, weeks).join('\n')
    expect(text).toContain('Claims: 5 (instagram 3, none 1, unknown 1)')
    expect(text).toContain('New pages: 1 (none 1)')
    expect(text).not.toMatch(/\b(c\d|l1|u1)\b/)
  })
})
