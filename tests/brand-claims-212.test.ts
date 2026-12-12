// =============================================================================
// Ticket 212: a brand claims its directory entry and attests
// =============================================================================
// The database half (approval in one transaction, the 159 owner rule, RLS,
// CHECKs, down) is pinned in tests/migrations/directory-brand-claims.test.ts.
// Here: the claim checks (a second claimant is refused), the founder's answer
// (a decline leaves the brand untouched), the claimant's own edits (prices
// still meet the 211 range rule), and the signed-out claim link.

import { NextRequest } from 'next/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@supabase/ssr', () => ({
  createServerClient: vi.fn(() => ({
    auth: { getUser: async () => ({ data: { user: null } }) },
  })),
}))

import { brandClaimHref } from '@/components/marketplace/ClaimBrandLink'
import {
  BRAND_CLAIM_ATTEST_VERSION,
  CLAIM_MESSAGES,
  REVIEW_MESSAGES,
  approveBrandClaim,
  brandClaimAttestText,
  declineBrandClaim,
  ownerProductSchema,
  saveOwnedBrand,
  saveOwnedProduct,
  submitBrandClaim,
} from '@/lib/marketplace/brandClaims'

const { proxy } = await import('@/proxy')

const ANA = 'a0000000-0000-4000-8000-000000000001'
const BEN = 'a0000000-0000-4000-8000-000000000002'
const ADMIN = 'a0000000-0000-4000-8000-00000000000a'
const BRAND = 'b0000000-0000-4000-8000-000000000001'
const PRODUCT = 'd0000000-0000-4000-8000-000000000001'

// ─── A small in-memory stand-in for the service client ────────────────────────
type Row = Record<string, unknown>
type Write = { table: string; op: 'insert' | 'update'; values: Row }

function fakeDb(tables: Record<string, Row[]>, rpc: (name: string, args: Row) => unknown = () => null) {
  const writes: Write[] = []
  const rpcCalls: { name: string; args: Row }[] = []

  const from = (table: string) => {
    const preds: ((r: Row) => boolean)[] = []
    let op: 'select' | 'insert' | 'update' = 'select'
    let values: Row = {}
    let headCount = false
    const match = () => (tables[table] ?? []).filter((r) => preds.every((p) => p(r)))

    const run = () => {
      if (op === 'insert') {
        const row = { id: `new-${(tables[table] ?? []).length + 1}`, created_at: new Date().toISOString(), ...values }
        ;(tables[table] ??= []).push(row)
        return { data: [row], error: null }
      }
      if (op === 'update') {
        const hit = match()
        for (const r of hit) Object.assign(r, values)
        return { data: hit.map((r) => ({ id: r.id })), error: null }
      }
      const rows = match()
      return headCount ? { data: null, count: rows.length, error: null } : { data: rows, error: null }
    }

    const q = {
      select: (_cols?: string, opts?: { head?: boolean }) => {
        if (opts?.head) headCount = true
        return q
      },
      eq: (k: string, v: unknown) => (preds.push((r) => r[k] === v), q),
      gte: (k: string, v: string) => (preds.push((r) => String(r[k]) >= v), q),
      insert: (v: Row) => {
        op = 'insert'
        values = v
        writes.push({ table, op, values: v })
        return q
      },
      update: (v: Row) => {
        op = 'update'
        values = v
        writes.push({ table, op, values: v })
        return q
      },
      maybeSingle: async () => {
        const { data, error } = run()
        return { data: (data as Row[] | null)?.[0] ?? null, error }
      },
      single: async () => {
        const { data, error } = run()
        return { data: (data as Row[] | null)?.[0] ?? null, error }
      },
      then: (resolve: (v: unknown) => unknown) => resolve(run()),
    }
    return q
  }

  const client = {
    from,
    rpc: async (name: string, args: Row) => {
      rpcCalls.push({ name, args })
      return { data: rpc(name, args), error: null }
    },
  }
  return { client: client as never, writes, rpcCalls, tables }
}

const listed = (over: Row = {}) => ({ id: BRAND, name: 'Listed Co', status: 'listed', claimed_by: null, ...over })
const claimInput = { brand_id: BRAND, role_at_brand: 'owner', contact_email: ' Ana@Listed.co ', attest: true }

// ─── Submitting a claim ───────────────────────────────────────────────────────
describe('submitBrandClaim', () => {
  it('saves a pending claim with the attest version, and touches nothing on the brand', async () => {
    const db = fakeDb({ directory_brands: [listed()], directory_brand_claims: [] })
    const res = await submitBrandClaim(db.client, ANA, claimInput)
    expect(res.ok).toBe(true)
    expect(db.writes).toHaveLength(1)
    expect(db.writes[0]).toMatchObject({
      table: 'directory_brand_claims',
      op: 'insert',
      values: {
        brand_id: BRAND,
        claimant_id: ANA,
        contact_email: 'ana@listed.co',
        attest_version: BRAND_CLAIM_ATTEST_VERSION,
        status: 'pending',
      },
    })
  })

  it('refuses a second claimant once the brand has an owner', async () => {
    const db = fakeDb({ directory_brands: [listed({ claimed_by: ANA })], directory_brand_claims: [] })
    const res = await submitBrandClaim(db.client, BEN, claimInput)
    expect(res).toMatchObject({ ok: false, code: 'ALREADY_CLAIMED', error: CLAIM_MESSAGES.ALREADY_CLAIMED })
    expect(db.writes).toHaveLength(0)
  })

  it('tells the owner it is already theirs', async () => {
    const db = fakeDb({ directory_brands: [listed({ claimed_by: ANA })], directory_brand_claims: [] })
    expect(await submitBrandClaim(db.client, ANA, claimInput)).toMatchObject({ ok: false, code: 'ALREADY_YOURS' })
  })

  it('refuses a brand that is not listed', async () => {
    const db = fakeDb({ directory_brands: [listed({ status: 'draft' })], directory_brand_claims: [] })
    expect(await submitBrandClaim(db.client, ANA, claimInput)).toMatchObject({ ok: false, code: 'NOT_FOUND' })
  })

  it('refuses a second open claim from the same person', async () => {
    const db = fakeDb({
      directory_brands: [listed()],
      directory_brand_claims: [{ id: 'c1', brand_id: BRAND, claimant_id: ANA, status: 'pending' }],
    })
    expect(await submitBrandClaim(db.client, ANA, claimInput)).toMatchObject({ ok: false, code: 'ALREADY_PENDING' })
  })

  it('stops at 3 claims in 24 hours', async () => {
    const now = new Date().toISOString()
    const db = fakeDb({
      directory_brands: [listed()],
      directory_brand_claims: [1, 2, 3].map((n) => ({
        id: `c${n}`,
        brand_id: `other-${n}`,
        claimant_id: ANA,
        status: 'declined',
        created_at: now,
      })),
    })
    expect(await submitBrandClaim(db.client, ANA, claimInput)).toMatchObject({ ok: false, code: 'RATE_LIMITED' })
  })

  it('needs a role, an email and the attest box', async () => {
    const db = fakeDb({ directory_brands: [listed()], directory_brand_claims: [] })
    const res = await submitBrandClaim(db.client, ANA, { brand_id: BRAND, role_at_brand: 'fan', contact_email: 'x', attest: false })
    expect(res.ok).toBe(false)
    if (res.ok) return
    expect(Object.keys(res.fieldErrors ?? {}).sort()).toEqual(['attest', 'contact_email', 'role_at_brand'])
    expect(db.writes).toHaveLength(0)
  })

  it('attest text names the brand and never asks about race', () => {
    const text = brandClaimAttestText('Listed Co')
    expect(text).toContain('Listed Co')
    expect(text).not.toMatch(/black|race|verified/i)
  })
})

// ─── The founder's answer ─────────────────────────────────────────────────────
describe('approveBrandClaim', () => {
  it('approves through the one-transaction function', async () => {
    const db = fakeDb({}, () => 'approved')
    expect(await approveBrandClaim(db.client, 'c1', ADMIN)).toEqual({ ok: true })
    expect(db.rpcCalls).toEqual([
      { name: 'approve_directory_brand_claim', args: { p_claim_id: 'c1', p_admin_id: ADMIN } },
    ])
  })

  it('refuses a second claimant when the brand already has a different owner', async () => {
    const db = fakeDb({}, () => 'owner_conflict')
    expect(await approveBrandClaim(db.client, 'c2', ADMIN)).toEqual({
      ok: false,
      code: 'owner_conflict',
      error: REVIEW_MESSAGES.owner_conflict,
    })
    expect(db.writes).toHaveLength(0)
  })
})

describe('declineBrandClaim', () => {
  const pending = () => ({
    directory_brands: [listed()],
    directory_brand_claims: [{ id: 'c1', brand_id: BRAND, claimant_id: ANA, status: 'pending' }],
  })

  it('records the reason and leaves the brand untouched', async () => {
    const db = fakeDb(pending())
    expect(await declineBrandClaim(db.client, 'c1', ADMIN, 'email')).toEqual({ ok: true })
    expect(db.writes.map((w) => w.table)).toEqual(['directory_brand_claims'])
    expect(db.tables.directory_brand_claims![0]).toMatchObject({
      status: 'declined',
      decline_reason: 'email',
      reviewed_by: ADMIN,
    })
    expect(db.tables.directory_brands![0]).toEqual(listed())
  })

  it('needs a preset reason', async () => {
    const db = fakeDb(pending())
    expect(await declineBrandClaim(db.client, 'c1', ADMIN, 'because')).toMatchObject({ ok: false, code: 'reason' })
    expect(db.writes).toHaveLength(0)
  })

  it('refuses the admin’s own claim and one already answered', async () => {
    expect(await declineBrandClaim(fakeDb(pending()).client, 'c1', ANA, 'email')).toMatchObject({
      ok: false,
      code: 'self_review',
    })
    const answered = pending()
    answered.directory_brand_claims[0]!.status = 'approved'
    expect(await declineBrandClaim(fakeDb(answered).client, 'c1', ADMIN, 'email')).toMatchObject({
      ok: false,
      code: 'not_pending',
    })
  })
})

// ─── The claimant's own edits ─────────────────────────────────────────────────
describe('ownerProductSchema (the 211 price range rule)', () => {
  it('takes a range and a single price', () => {
    expect(ownerProductSchema.parse({ price_low: '4.99', price_high: '$6.50' })).toMatchObject({
      price_low_cents: 499,
      price_high_cents: 650,
    })
    expect(ownerProductSchema.parse({ price_low: '12', price_high: '' })).toMatchObject({
      price_low_cents: 1200,
      price_high_cents: 1200,
    })
  })

  it('refuses a high price below the low, a zero price and words', () => {
    const below = ownerProductSchema.safeParse({ price_low: '8', price_high: '5' })
    expect(below.success).toBe(false)
    expect(below.error?.issues[0]?.path).toEqual(['price_high'])
    expect(ownerProductSchema.safeParse({ price_low: '0', price_high: '' }).success).toBe(false)
    expect(ownerProductSchema.safeParse({ price_low: 'cheap', price_high: '' }).success).toBe(false)
  })
})

describe('saveOwnedProduct / saveOwnedBrand', () => {
  const owned = () => ({
    directory_brands: [listed({ claimed_by: ANA })],
    directory_products: [
      {
        id: PRODUCT,
        brand_id: BRAND,
        price_low_cents: 499,
        price_high_cents: 499,
        directory_brands: { claimed_by: ANA },
      },
    ],
  })

  it('saves the claimant’s price range and stamps brand_updated_at', async () => {
    const db = fakeDb(owned())
    const res = await saveOwnedProduct(db.client, ANA, PRODUCT, { price_low: '5', price_high: '7.25' })
    expect(res).toEqual({ ok: true })
    expect(db.tables.directory_products![0]).toMatchObject({ price_low_cents: 500, price_high_cents: 725 })
    expect(db.tables.directory_brands![0]!.brand_updated_at).toEqual(expect.any(String))
  })

  it('refuses a price range the 211 CHECK would refuse, before any write', async () => {
    const db = fakeDb(owned())
    const res = await saveOwnedProduct(db.client, ANA, PRODUCT, { price_low: '9', price_high: '3' })
    expect(res).toMatchObject({ ok: false, code: 'VALIDATION_ERROR' })
    expect(db.writes).toHaveLength(0)
  })

  it('refuses someone who does not hold the brand', async () => {
    const db = fakeDb(owned())
    expect(await saveOwnedProduct(db.client, BEN, PRODUCT, { price_low: '5', price_high: '' })).toMatchObject({
      ok: false,
      code: 'NOT_YOURS',
    })
    expect(await saveOwnedBrand(db.client, BEN, BRAND, { description: 'Mine now' })).toMatchObject({
      ok: false,
      code: 'NOT_YOURS',
    })
    expect(db.tables.directory_brands![0]!.description).toBeUndefined()
  })

  it('saves the brand’s own details, never its status', async () => {
    const db = fakeDb(owned())
    const res = await saveOwnedBrand(db.client, ANA, BRAND, {
      description: 'Small-batch hot sauce.',
      website_url: 'https://listed.co',
      status: 'hidden',
      claimed_by: BEN,
    })
    expect(res).toEqual({ ok: true })
    const brand = db.tables.directory_brands![0]!
    expect(brand).toMatchObject({ description: 'Small-batch hot sauce.', status: 'listed', claimed_by: ANA })
  })
})

// ─── Signed out ───────────────────────────────────────────────────────────────
describe('the claim link, signed out', () => {
  it('goes to sign-in and comes back to the claim page', async () => {
    const href = brandClaimHref('listed-co')
    expect(href).toBe('/claim/brand/listed-co')
    const res = await proxy(new NextRequest(`https://example.test${href}`))
    const loc = new URL(res.headers.get('location')!)
    expect(loc.pathname).toBe('/sign-in')
    expect(loc.searchParams.get('next')).toBe(href)
  })
})
