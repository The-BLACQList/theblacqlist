// =============================================================================
// Ticket 315: the re-file sheets, the plan, and the SQL it emits
// =============================================================================
// The audit and cuisine sheets go to the founder; only rows marked APPLY come
// back as a plan. tests/migrations/listings-on-subcategories.test.ts runs the
// emitted SQL against Postgres; these tests pin the sheet order, the checks
// the plan makes before any SQL exists, and the guards the SQL carries.
// =============================================================================

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

import { auditListing, buildTree, parseSeedCategories, type RefileExportRow } from '@/lib/listings/refileAudit'
import {
  AUDIT_HEADER,
  CUISINE_HEADER,
  auditSheet,
  cuisineSheet,
  detectSheetKind,
  emitApplySql,
  emitRollbackSql,
  parseCsv,
  planRefile,
  refileRunId,
  type DecidedSheet,
} from '@/lib/listings/refilePlan'

const tree = buildTree(parseSeedCategories(readFileSync(resolve(process.cwd(), 'supabase/seed.sql'), 'utf8')), [])
const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

function row(n: number, name: string, tagline: string, category_slug: string): RefileExportRow {
  return {
    id: ID(n),
    name,
    tagline,
    description: '',
    category_slug,
    parent_slug: null,
    entity_type: 'business',
    status: 'published',
    cuisine_slugs: [],
  }
}

function auditRow(over: Record<string, string>): Record<string, string> {
  const base = Object.fromEntries(AUDIT_HEADER.map((h) => [h, '']))
  return { ...base, listing_id: ID(1), name: 'A', exported_slug: 'beauty-grooming', current_slug: 'beauty-grooming', ...over }
}

function audit(rows: Record<string, string>[]): DecidedSheet {
  return { file: 'audit.csv', kind: 'audit', rows }
}

describe('the sheets', () => {
  const results = [
    auditListing(row(1, 'Fade Kings', 'Barbershop for fades, beard trims and shaves', 'beauty-grooming'), tree)!,
    auditListing(row(2, 'Mystery Co', 'Doing great things', 'food-dining'), tree)!,
  ]

  it('put low rows first and fill APPLY only on high rows', () => {
    const { header, rows } = parseCsv(auditSheet(results).join('\n'))
    expect(header).toEqual([...AUDIT_HEADER])
    expect(detectSheetKind(header)).toBe('audit')
    expect(rows.map((r) => [r.name, r.confidence, r.DECISION])).toEqual([
      ['Mystery Co', 'low', ''],
      ['Fade Kings', 'high', 'APPLY'],
    ])
  })

  it('give each cuisine suggestion its own row, low first, blanks last', () => {
    const r = row(3, 'Kitchen', '', 'restaurants')
    const lines = cuisineSheet([
      {
        listing: r,
        categoryName: 'Restaurants',
        suggestions: [
          { slug: 'soul-food-southern', matched: ['soul food'], confidence: 'high' },
          { slug: 'seafood', matched: ['fish'], confidence: 'low' },
        ],
      },
      { listing: row(4, 'Plain', '', 'restaurants'), categoryName: 'Restaurants', suggestions: [] },
    ])
    const { header, rows } = parseCsv(lines.join('\n'))
    expect(header).toEqual([...CUISINE_HEADER])
    expect(detectSheetKind(header)).toBe('cuisine')
    expect(rows.map((x) => [x.suggested_cuisine, x.DECISION])).toEqual([
      ['seafood', ''],
      ['soul-food-southern', 'APPLY'],
      ['', ''],
    ])
  })

  it('survive commas and quotes in a name', () => {
    const r = row(5, 'Smith, Jones & "Co"', 'Barbershop for fades, beard trims and shaves', 'beauty-grooming')
    const { rows } = parseCsv(auditSheet([auditListing(r, tree)!]).join('\n'))
    expect(rows[0]?.name).toBe('Smith, Jones & "Co"')
  })
})

describe('planRefile', () => {
  it('reads APPLY and MOVE, skips SKIP and blank', () => {
    const plan = planRefile(
      [
        audit([
          auditRow({ suggested_slug: 'barber-shops', DECISION: 'APPLY' }),
          auditRow({ listing_id: ID(2), suggested_slug: 'hair-salons', DECISION: 'move' }),
          auditRow({ listing_id: ID(3), suggested_slug: 'hair-salons', DECISION: 'SKIP' }),
          auditRow({ listing_id: ID(4), suggested_slug: 'hair-salons' }),
        ]),
      ],
      tree
    )
    expect(plan.problems).toEqual([])
    expect(plan.moves.map((m) => [m.listingId, m.toSlug])).toEqual([
      [ID(1), 'barber-shops'],
      [ID(2), 'hair-salons'],
    ])
    expect(plan.skipped).toBe(2)
  })

  it('refuses a group, a retired slug, an unknown slug, a bad id and an odd decision', () => {
    const plan = planRefile(
      [
        audit([
          auditRow({ suggested_slug: 'food-dining', DECISION: 'APPLY' }),
          auditRow({ listing_id: ID(2), suggested_slug: 'mens-grooming', DECISION: 'APPLY' }),
          auditRow({ listing_id: ID(3), suggested_slug: 'no-such-thing', DECISION: 'APPLY' }),
          auditRow({ listing_id: 'nope', suggested_slug: 'barber-shops', DECISION: 'APPLY' }),
          auditRow({ listing_id: ID(5), suggested_slug: 'barber-shops', DECISION: 'YES' }),
          auditRow({ listing_id: ID(6), suggested_slug: 'beauty-grooming', DECISION: 'APPLY' }),
        ]),
      ],
      tree
    )
    expect(plan.moves).toEqual([])
    expect(plan.problems).toHaveLength(6)
    expect(plan.problems.join('\n')).toMatch(/is a group/)
    expect(plan.problems.join('\n')).toMatch(/is retired/)
    expect(plan.problems.join('\n')).toMatch(/not a category/)
    expect(plan.problems.join('\n')).toMatch(/not a listing id/)
    expect(plan.problems.join('\n')).toMatch(/not APPLY or SKIP/)
  })

  it('refuses one listing marked for two subcategories', () => {
    const plan = planRefile(
      [
        audit([
          auditRow({ suggested_slug: 'barber-shops', DECISION: 'APPLY' }),
          auditRow({ suggested_slug: 'hair-salons', DECISION: 'APPLY' }),
        ]),
      ],
      tree
    )
    expect(plan.problems.join('\n')).toMatch(/both "barber-shops" and "hair-salons"/)
  })

  it('splits typed cuisine slugs and refuses ones that are not values', () => {
    const plan = planRefile(
      [
        {
          file: 'cuisine.csv',
          kind: 'cuisine',
          rows: [
            { listing_id: ID(1), name: 'A', suggested_cuisine: 'caribbean; seafood', DECISION: 'APPLY' },
            { listing_id: ID(1), name: 'A', suggested_cuisine: 'seafood', DECISION: 'APPLY' },
            { listing_id: ID(2), name: 'B', suggested_cuisine: 'thai', DECISION: 'APPLY' },
          ],
        },
      ],
      tree
    )
    expect(plan.cuisines.map((c) => `${c.listingId.slice(-1)}:${c.valueSlug}`)).toEqual(['1:caribbean', '1:seafood'])
    expect(plan.problems.join('\n')).toMatch(/"thai" is not a Cuisine value/)
  })
})

describe('the run id and the SQL', () => {
  const rows = [
    auditRow({ suggested_slug: 'barber-shops', DECISION: 'APPLY' }),
    auditRow({ listing_id: ID(2), suggested_slug: 'hair-salons', DECISION: 'APPLY' }),
  ]
  const plan = planRefile([audit(rows)], tree)

  it('gives the same decisions the same run id, in any order', () => {
    const again = planRefile([audit([...rows].reverse())], tree)
    expect(refileRunId(again)).toBe(refileRunId(plan))
    expect(refileRunId(plan)).toMatch(/^315-[0-9a-f]{12}$/)
    const other = planRefile([audit([rows[0]!])], tree)
    expect(refileRunId(other)).not.toBe(refileRunId(plan))
  })

  it('writes one transaction that refuses to run twice and checks for drift', () => {
    const sql = emitApplySql(plan, refileRunId(plan), 'audit.csv')
    expect(sql.match(/^BEGIN;$/gm)).toHaveLength(1)
    expect(sql.match(/^COMMIT;$/gm)).toHaveLength(1)
    expect(sql).toContain("'ops_refile_apply'")
    expect(sql).toContain('moved since the export')
    expect(sql).toContain(`'${ID(2)}'::uuid`)
    expect(sql).toContain("'hair-salons'")
  })

  it('keeps a listing name from breaking out of its comment', () => {
    const p = planRefile([audit([auditRow({ name: 'Bad */ DROP TABLE x; --\nname', suggested_slug: 'barber-shops', DECISION: 'APPLY' })])], tree)
    const sql = emitApplySql(p, refileRunId(p), 'audit.csv')
    expect(sql).not.toContain('Bad */')
    expect(sql).not.toMatch(/^name/m)
  })

  it('writes a rollback that refuses to run twice', () => {
    const sql = emitRollbackSql(refileRunId(plan))
    expect(sql).toContain("'ops_refile_apply'")
    expect(sql).toContain("'ops_refile_rollback'")
    expect(sql.match(/^COMMIT;$/gm)).toHaveLength(1)
  })
})
