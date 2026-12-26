// =============================================================================
// Community-aggregate privacy threshold
// =============================================================================
// /flow-map publishes a promise to the community: a named business, city or
// category only appears once AGGREGATE_MIN_TRANSACTIONS or more distinct
// transactions, from AGGREGATE_MIN_CONTRIBUTORS or more different people, are
// behind its total. tests/five-people-493.test.ts runs the people half.
//
// Before this suite the promise was kept by exactly ONE of the per-entity
// queries that back it — a bare `.gte('transaction_count', 5)` on the flow_edges
// query in app/api/flow-map/summary/route.ts. The other per-entity queries
// carried nothing, so a business with a single receipt was published by name,
// with its exact dollar total and transaction_count: 1, on the public page, on
// the public JSON API, and on /account/community-spend.
//
// So this file guards two different things:
//
//   1. The module's own logic (pure, cheap).
//   2. That every per-entity query in the four surfaces still carries the
//      threshold — asserted by parsing the source, because vitest runs
//      environment: 'node' with no jsdom, and these are Server Components and
//      route handlers that cannot be rendered here. Source-parsing is the same
//      guard tests/account-surfaces.test.ts uses for the RLS policy it protects.
//      Deleting a .gte() should fail CI, not quietly widen a published promise.
// =============================================================================

import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'

import {
  AGGREGATE_MIN_CONTRIBUTORS,
  AGGREGATE_MIN_TRANSACTIONS,
  meetsAggregateThreshold,
  filterToPublishable,
  applyAggregateThreshold,
  communityTotals,
  TOTALS_HELD_NOTE,
} from '@/lib/spend/aggregate-privacy'

// ── The threshold itself ────────────────────────────────────────────────────

describe('AGGREGATE_MIN_TRANSACTIONS', () => {
  it('is 5, matching the sentence published on /flow-map/methodology', () => {
    expect(AGGREGATE_MIN_TRANSACTIONS).toBe(5)
  })

  it('is the number the privacy notice interpolates, so copy cannot drift', () => {
    const page = readFileSync(
      // Ticket 171 moved the privacy notice off the map and onto the method page.
      path.resolve(process.cwd(), 'app/(public)/flow-map/methodology/page.tsx'),
      'utf8'
    )
    // The notice must render the constant, not a hardcoded digit. If someone
    // types "5" back into the copy, changing the constant would silently make
    // the page lie.
    expect(page).toContain('{AGGREGATE_MIN_TRANSACTIONS}')
    expect(page).toContain('{AGGREGATE_MIN_CONTRIBUTORS}')
  })
})

describe('meetsAggregateThreshold', () => {
  it('rejects a single-transaction entity — the disclosure the threshold exists for', () => {
    expect(meetsAggregateThreshold({ transaction_count: 1 })).toBe(false)
  })

  it('rejects one short of the bar', () => {
    expect(meetsAggregateThreshold({ transaction_count: AGGREGATE_MIN_TRANSACTIONS - 1 })).toBe(
      false
    )
  })

  it('accepts exactly at the bar — the boundary is inclusive, matching .gte()', () => {
    expect(meetsAggregateThreshold({ transaction_count: AGGREGATE_MIN_TRANSACTIONS })).toBe(true)
  })

  it('accepts above the bar', () => {
    expect(meetsAggregateThreshold({ transaction_count: 400 })).toBe(true)
  })

  it('rejects zero', () => {
    expect(meetsAggregateThreshold({ transaction_count: 0 })).toBe(false)
  })
})

describe('filterToPublishable', () => {
  it('drops sub-threshold rows and keeps the rest, in order', () => {
    const rows = [
      { entity_id: 'a', transaction_count: 12 },
      { entity_id: 'b', transaction_count: 1 },
      { entity_id: 'c', transaction_count: 5 },
      { entity_id: 'd', transaction_count: 4 },
    ]
    expect(filterToPublishable(rows).map((r) => r.entity_id)).toEqual(['a', 'c'])
  })

  it('returns an empty array when nothing clears the bar — an empty page is the correct outcome', () => {
    expect(filterToPublishable([{ transaction_count: 1 }, { transaction_count: 2 }])).toEqual([])
  })

  it('handles an empty input', () => {
    expect(filterToPublishable([])).toEqual([])
  })
})

describe('applyAggregateThreshold', () => {
  it('pushes a gte on transaction_count into the query builder and returns the chain', () => {
    const calls: Array<[string, number]> = []
    const builder = {
      gte(column: string, value: number) {
        calls.push([column, value])
        return this
      },
    }

    const returned = applyAggregateThreshold(builder)

    expect(calls).toEqual([['transaction_count', AGGREGATE_MIN_TRANSACTIONS]])
    expect(returned).toBe(builder)
  })
})

// ── Every per-entity query still carries the threshold ──────────────────────

describe('per-entity aggregate queries are gated at the threshold', () => {
  function source(file: string): string {
    return readFileSync(path.resolve(process.cwd(), file), 'utf8')
  }

  // Every surface that publishes a named entity beside a dollar figure.
  //
  // The CSV export is on this list deliberately. It is the one surface that
  // publishes the WHOLE publishable set rather than a top-10 slice, which makes
  // it the surface where a dropped gate would disclose the most — every
  // sub-threshold business by name, in a file built for redistribution.
  //
  // Ticket 493: the reads themselves moved into one module, because the bar now
  // needs the people too and `flow_nodes` can't say how many there are.
  const SURFACES = [
    'app/(public)/flow-map/page.tsx',
    'app/api/flow-map/summary/route.ts',
    'app/api/flow-map/export/route.ts',
    'app/api/community-spend/route.ts',
    'app/account/community-spend/page.tsx',
  ] as const

  const TOTAL_SURFACES = [
    'app/(public)/flow-map/page.tsx',
    'app/api/flow-map/summary/route.ts',
    'app/api/community-spend/route.ts',
    'app/account/community-spend/page.tsx',
    'app/page.tsx',
  ] as const

  const GATED_READS = 'lib/spend/publishable-spend.ts'

  it.each(SURFACES)('%s publishes only ids that clear both bars', (file) => {
    const src = source(file)
    expect(src).toContain("from '@/lib/spend/publishable-spend'")
    expect(src).toMatch(/publishableIds\(\w+(\.data)?\)/)
  })

  it('the gated reads carry the receipt bar and take only publishable ids', () => {
    const src = source(GATED_READS)
    // A read that selects an amount goes through applyAggregateThreshold and an
    // id list built from publishableIds; the id-only node lookup carries none.
    const amountReads = src.match(/\.select\('[^']*total_amount_cents[^']*'\)/g) ?? []
    expect(amountReads).toHaveLength(2)
    expect(src.match(/applyAggregateThreshold\(\s*serviceClient/g) ?? []).toHaveLength(2)
    expect(src).toContain(
      "nodeType === 'business' ? publishable.businesses : publishable.cities"
    )
    expect(src).toContain('publishable.pairs.has(')
  })

  it('only /flow-map reads flow_nodes itself, for lines, and hands the ids that may show figures', () => {
    for (const file of SURFACES) {
      const src = source(file)
      const direct = src.match(/\.from\('flow_(nodes|edges)'\)/g) ?? []
      if (file !== 'app/(public)/flow-map/page.tsx') {
        expect(direct, `${file} reads the graph around ${GATED_READS}`).toEqual([])
        continue
      }
      // Ticket 250: business nodes at the line bar. buildSiloBusinesses zeroes
      // every figure whose id isn't publishable.
      expect(direct).toHaveLength(1)
      expect(src).toContain(".gte('transaction_count', LINK_MIN_TRANSACTIONS)")
      expect(src).toContain('publishableIds: publishable.businesses')
    }
  })

  it('only /flow-map reads at the line bar, never an API, export or account surface', () => {
    for (const file of SURFACES) {
      if (file === 'app/(public)/flow-map/page.tsx') continue
      expect(source(file)).not.toContain('LINK_MIN_TRANSACTIONS')
    }
  })

  it('no surface hardcodes the threshold value in a query', () => {
    for (const file of [...SURFACES, GATED_READS]) {
      expect(source(file)).not.toMatch(/\.gte\('transaction_count',\s*\d/)
    }
  })

  it('connections come from the gated read, not from a query of their own', () => {
    expect(source('app/api/flow-map/summary/route.ts')).toContain('readTopEdges(')
  })

  // The threshold is only worth what the table underneath it enforces. These
  // three tables were granted `TO anon, authenticated USING (true)` by
  // 20260511000001_receipt_community_spend.sql, so anyone could query them
  // directly through PostgREST with the publishable key that ships in every page
  // bundle — unfiltered, including sub-threshold rows and rows whose owner set
  // aggregate_opt_out. 20260815010000 drops all three; the migration-state suite
  // at the bottom of this file pins that they stay dropped.
  //
  // What this test pins is the prerequisite that made dropping them safe: no
  // surface may read these tables with the user-scoped client. If one did,
  // dropping the policy would silently empty that page instead of hardening it.
  it('every read of the three aggregate tables goes through the service client', () => {
    const AGGREGATE_TABLES = ['spend_events', 'flow_nodes', 'flow_edges']

    for (const file of [
      ...SURFACES,
      'app/page.tsx',
      'lib/spend/counted-spend.ts',
      GATED_READS,
    ]) {
      const src = source(file)
      for (const table of AGGREGATE_TABLES) {
        // Walk backwards from each .from('<table>') to the client it hangs off.
        // A user-scoped read reads `await supabase\n  .from('flow_nodes')`.
        const pattern = new RegExp(`(\\w+)\\s*\\n?\\s*\\.from\\('${table}'\\)`, 'g')
        for (const [, receiver] of src.matchAll(pattern)) {
          expect(
            receiver,
            `${file} reads ${table} via "${receiver}" — must be the service client`
          ).toMatch(/service/i)
        }
      }
    }
  })

  // Ticket 286: with one counted receipt, the total IS that receipt.
  it.each([...TOTAL_SURFACES])('%s adds up counted rows only through communityTotals', (file) => {
    const src = source(file)
    expect(src).toContain('readCountedSpend(')
    expect(src).toMatch(/communityTotals\(\w+(\.data)?\)/)
    // No second sum, count or fallback figure beside the helper.
    expect(src).not.toMatch(/\.reduce\([^)]*amount_cents/)
    expect(src).not.toMatch(/(spendRows|spendData|totalData|spendRes\.data|rows)\.length/)
    expect(src).not.toMatch(/totals\??\.\w+ \?\? 0/)
  })

  it('the Latest list and the category totals are held with the totals', () => {
    expect(source('app/(public)/flow-map/page.tsx')).toContain('latestPublishable(totals ? spendData : [], publishable.businesses)')
    expect(source('app/account/community-spend/page.tsx')).toContain(
      'if (totals && spentListingIds.length > 0)'
    )
  })
})

describe('communityTotals (ticket 286)', () => {
  const rows = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      amount_cents: 1000 + i,
      listing_id: `b${i % 2}`,
      person: i + 1,
    }))

  it.each([0, 1, AGGREGATE_MIN_TRANSACTIONS - 1])('is null, never zero, at %i receipts', (n) => {
    expect(communityTotals(rows(n))).toBeNull()
  })

  it('publishes at the bar', () => {
    expect(communityTotals(rows(AGGREGATE_MIN_TRANSACTIONS))).toEqual({
      amountCents: 5010,
      receipts: AGGREGATE_MIN_TRANSACTIONS,
      businesses: 2,
    })
  })

  it('takes the number in the held words from the constant', () => {
    expect(TOTALS_HELD_NOTE).toContain(`${AGGREGATE_MIN_CONTRIBUTORS} different people`)
  })
})

// ── The RLS grant underneath the threshold ──────────────────────────────────
// The application-side guards above are worthless if the table is readable
// around them. Every read path uses the service role (pinned above), so anon and
// authenticated need no SELECT policy at all — and while they had one, the
// published promise ("a named business only appears once 5 or more distinct
// transactions are behind its total", "users can opt out at any time") was true
// of the rendered pages and false of the database.
//
// This replays every migration in filename order and asserts the FINAL policy
// state, rather than grepping for the drop. A later migration that re-adds the
// grant under a new name fails here; a grep for "DROP POLICY" would not.

describe('RLS on the community-aggregate tables', () => {
  const AGGREGATE_TABLES = ['spend_events', 'flow_nodes', 'flow_edges'] as const

  /** Policy names on the three tables that grant SELECT to anon, after replaying `files`. */
  function anonSelectPoliciesAfter(files: readonly string[]): string[] {
    const dir = path.resolve(process.cwd(), 'supabase/migrations')
    const live = new Set<string>()

    for (const file of files) {
      const sql = readFileSync(path.join(dir, file), 'utf8')

      // CREATE POLICY "name" ON <table> ... ;  — body runs to the first semicolon.
      for (const [, name, table, body] of sql.matchAll(
        /CREATE POLICY\s+"([^"]+)"\s+ON\s+(\w+)([\s\S]*?);/g
      )) {
        if (!name || !table || !body) continue
        if (!AGGREGATE_TABLES.includes(table as (typeof AGGREGATE_TABLES)[number])) continue
        if (!/FOR\s+SELECT/i.test(body)) continue
        if (!/\bTO\b[^;]*\banon\b/i.test(body)) continue
        live.add(`${table}.${name}`)
      }

      for (const [, name, table] of sql.matchAll(
        /DROP POLICY(?:\s+IF EXISTS)?\s+"([^"]+)"\s+ON\s+(\w+)/g
      )) {
        live.delete(`${table}.${name}`)
      }
    }

    return [...live].sort()
  }

  const ALL_MIGRATIONS = readdirSync(path.resolve(process.cwd(), 'supabase/migrations'))
    .filter((f) => f.endsWith('.sql'))
    .sort()

  // Non-vacuity: a parser that matches nothing would pass the real assertion
  // silently. Replaying only the migration that CREATED the grant must find all
  // three, or the assertion below is meaningless.
  it('the parser finds all three grants in the migration that created them', () => {
    expect(anonSelectPoliciesAfter(['20260511000001_receipt_community_spend.sql'])).toEqual([
      'flow_edges.flow_edges_public_select',
      'flow_nodes.flow_nodes_public_select',
      'spend_events.spend_events_public_select',
    ])
  })

  it('no anon SELECT policy survives on spend_events, flow_nodes or flow_edges', () => {
    expect(anonSelectPoliciesAfter(ALL_MIGRATIONS)).toEqual([])
  })

  it('RLS is never disabled on the three tables', () => {
    const dir = path.resolve(process.cwd(), 'supabase/migrations')
    for (const file of ALL_MIGRATIONS) {
      const sql = readFileSync(path.join(dir, file), 'utf8')
      for (const table of AGGREGATE_TABLES) {
        expect(
          sql,
          `${file} disables RLS on ${table} — with no SELECT policy that would make it world-readable`
        ).not.toMatch(new RegExp(`ALTER TABLE\\s+${table}\\s+DISABLE ROW LEVEL SECURITY`, 'i'))
      }
    }
  })
})

// ── The opt-out reaches the flow graph ──────────────────────────────────────
// /flow-map used to promise "users can opt out of community aggregates at any
// time" — a claim removed in #80 (2026-08-17) because no such opt-out exists;
// the real window is per-receipt and closes at approval, and /flow-map and
// /flow-map/methodology now say so. The paragraph below is kept in the past
// tense on purpose: what follows is the write-path defect that promise was
// hiding, and that defect is what these tests still guard.
//
// Until 2026-08-16 the promise was kept by exactly one of the two figures
// on the page. The headline reads spend_events with .eq('aggregate_opt_out',
// false); the named-business table directly beneath it reads flow_nodes, which
// has NO opt-out column at all. An opted-out user was excluded from the total
// and still counted in the ranking under it — the opt-out failing in precisely
// the place where a name sits beside a dollar figure.
//
// Because flow_nodes cannot carry the flag, the exclusion can only happen at
// write time. That makes two things load-bearing, and both are pinned here:
// that lib/spend/applyReceiptReview.ts remains the sole writer (admin and owner
// approvals both call it, ticket 183), and that its guard tests the
// flag. If a second write path appears, the first test fails rather than the
// promise quietly breaking again.

describe('opted-out spend never enters the flow graph', () => {
  const WRITER = 'lib/spend/applyReceiptReview.ts'
  const UNDO = 'lib/spend/reverseReceiptReview.ts'
  const GRAPH_TABLES = ['flow_nodes', 'flow_edges'] as const
  const MUTATIONS = ['.insert(', '.update(', '.upsert(', '.delete('] as const

  function sourceFiles(): string[] {
    const roots = ['app', 'lib', 'components'].map((d) => path.resolve(process.cwd(), d))
    const out: string[] = []
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name)
        if (entry.isDirectory()) walk(full)
        else if (/\.tsx?$/.test(entry.name)) out.push(full)
      }
    }
    roots.forEach(walk)
    return out
  }

  /** Files containing a mutating query against flow_nodes or flow_edges. */
  function graphWriters(): string[] {
    const found = new Set<string>()
    for (const file of sourceFiles()) {
      const src = readFileSync(file, 'utf8')
      for (const table of GRAPH_TABLES) {
        const needle = `.from('${table}')`
        for (let at = src.indexOf(needle); at !== -1; at = src.indexOf(needle, at + 1)) {
          // A supabase-js chain ends at the statement, so the mutation verb sits
          // within a few lines of .from(). 400 chars covers the longest chain in
          // this repo without spilling into the next statement.
          const chain = src.slice(at, at + 400)
          if (MUTATIONS.some((verb) => chain.includes(verb))) {
            found.add(path.relative(process.cwd(), file))
          }
        }
      }
    }
    return [...found].sort()
  }

  it('only the review and its undo write to flow_nodes and flow_edges', () => {
    // The whole design rests on this. Another writer would need its own guard,
    // and nothing else in the suite would notice it was missing.
    expect(graphWriters()).toEqual([WRITER, UNDO])
  })

  it('the undo skips opted-out spend before it touches a total', () => {
    const src = readFileSync(path.resolve(process.cwd(), UNDO), 'utf8')
    const loop = src.slice(src.indexOf('for (const event of events'))
    const guard = loop.indexOf('if (!event.listing_id || event.aggregate_opt_out) continue')
    expect(guard, 'the undo no longer skips opted-out spend').toBeGreaterThan(-1)
    expect(loop.indexOf('takeOff(')).toBeGreaterThan(guard)
    // The last-purchase time it puts back must not come from opted-out spend.
    expect(loop).toMatch(/\.from\('spend_events'\)[\s\S]{0,200}\.eq\('aggregate_opt_out', false\)/)
  })

  it('the guard around the flow-graph writes tests aggregate_opt_out', () => {
    const src = readFileSync(path.resolve(process.cwd(), WRITER), 'utf8')

    // The CALL, not the declaration — `async function upsertFlowNode(` appears
    // first in the file and has no guard above it.
    const firstWrite = src.indexOf('await upsertFlowNode(')
    expect(firstWrite, 'no upsertFlowNode call found — this test needs rewriting').toBeGreaterThan(
      -1
    )

    const guardStart = src.lastIndexOf('if (', firstWrite)
    expect(guardStart, 'the flow-graph writes are not inside an if').toBeGreaterThan(-1)

    const guard = src.slice(guardStart, firstWrite)
    expect(
      guard,
      `the guard before the flow-graph writes must exclude opted-out spend: ${guard}`
    ).toContain('!receipt.aggregate_opt_out')
  })

  it('spend_events still records the flag, so a recompute can tell rows apart', () => {
    // The code fix stops new opted-out spend entering the graph. It does not
    // correct totals already stored — that recompute is a GATE-DATA decision,
    // and spend_events.aggregate_opt_out is the only record of which historical
    // rows must come back out. Dropping it would make the correction impossible.
    const src = readFileSync(path.resolve(process.cwd(), WRITER), 'utf8')
    const insert = src.slice(src.indexOf("from('spend_events')"))
    expect(insert.slice(0, 400)).toContain('aggregate_opt_out: receipt.aggregate_opt_out')
  })
})

// ── The methodology document tracks the pipeline it describes ───────────────
// docs/blacqlist/flow-map/data-sourcing-and-methodology.md is the file anyone
// citing a community-spend figure is sent to. It carries the same maintenance
// contract /how-ranking-works does — "if the pipeline changes, this file changes
// in the same PR" — and a methodology doc that has drifted from the code is
// worse than none, because it is quotable.
//
// Two things in it are mechanically checkable, so they are checked here rather
// than trusted: the one number it states, and the file paths it names as the
// sole write paths. Prose can only be kept honest by reading it.

describe('community-spend methodology doc', () => {
  const DOC = readFileSync(
    path.resolve(process.cwd(), 'docs/blacqlist/flow-map/data-sourcing-and-methodology.md'),
    'utf8'
  )

  it('states the same threshold the code enforces', () => {
    // The doc hardcodes the digit (it is prose, it cannot interpolate). If the
    // constant moves and the doc does not, every figure it explains is wrong.
    expect(DOC).toContain(`AGGREGATE_MIN_TRANSACTIONS = ${AGGREGATE_MIN_TRANSACTIONS}`)
    expect(DOC).toContain(`transaction_count >= ${AGGREGATE_MIN_TRANSACTIONS}`)
  })

  it('names files that exist — a rename must not leave the doc pointing at nothing', () => {
    const CITED = [
      'lib/actions/spend/approveReceipt.ts',
      'lib/spend/applyReceiptReview.ts',
      'lib/actions/spend/createReceiptSubmission.ts',
      'lib/actions/spend/rejectReceipt.ts',
      'lib/actions/account/deleteAccount.ts',
      'lib/spend/aggregate-privacy.ts',
      'app/(public)/flow-map/page.tsx',
      'app/api/flow-map/summary/route.ts',
      'app/api/community-spend/route.ts',
      'app/account/community-spend/page.tsx',
      'supabase/migrations/20260511000001_receipt_community_spend.sql',
      'supabase/migrations/20260815010000_spend_aggregate_rls_close_anon_read.sql',
    ] as const

    for (const file of CITED) {
      expect(DOC, `the doc must cite ${file}`).toContain(file)
      expect(() => readFileSync(path.resolve(process.cwd(), file), 'utf8')).not.toThrow()
    }
  })
})
