// Ticket 492: ownership documents go 12 months after the decision, and with the
// account. Rows live in a small in-memory database, so the rules are tested on
// what is left rather than on the order of the calls.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { isDeletedRequester } from '@/lib/listings/booking'
import { clearPrivateRecords } from '@/lib/services/account/privateRecords'
import {
  claimDocumentPaths,
  documentCutoff,
  listingDocumentPaths,
  purgeOldOwnershipDocuments,
} from '@/lib/services/expiry/ownershipDocuments'

type Row = Record<string, unknown> & { id: string }
type Tables = Record<'claims' | 'listings' | 'booking_requests', Row[]>

const NOW = new Date('2028-01-15T09:00:00.000Z')
const OLD = '2027-01-15T08:59:59.000Z'
const RECENT = '2027-01-15T09:00:01.000Z'
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const claimDoc = (n: number) => `claims/${id(n)}/${id(n + 1000)}.pdf`
const pageDoc = (page: number, n: number) => `listings/${id(page)}/verification/${id(n)}.pdf`

function world(
  seed: Partial<Tables>,
  opts: { extraFiles?: string[]; removeFails?: boolean; duringRemove?: () => void; updateFails?: string } = {}
) {
  const db: Tables = { claims: [], listings: [], booking_requests: [], ...seed }
  const files = new Set<string>(opts.extraFiles ?? [])
  for (const r of db.claims) for (const p of (r.verification_doc_paths as string[]) ?? []) files.add(p)
  for (const r of db.listings) for (const p of (r.verification_docs as string[]) ?? []) files.add(p)

  const from = (table: keyof Tables) => {
    const tests: ((r: Row) => boolean)[] = []
    let patch: Partial<Row> | null = null
    let max = Infinity
    const q = {
      select: () => q,
      update: (p: Partial<Row>) => ((patch = p), q),
      eq: (k: string, v: unknown) => (tests.push((r) => r[k] === v), q),
      in: (k: string, v: readonly unknown[]) => (tests.push((r) => v.includes(r[k])), q),
      not: (k: string) => (tests.push((r) => r[k] != null), q),
      lt: (k: string, v: string) => (tests.push((r) => r[k] != null && String(r[k]) < v), q),
      order: () => q,
      limit: (n: number) => ((max = n), q),
      then: (ok: (v: unknown) => void) => {
        if (patch && opts.updateFails === table) return ok({ data: null, error: { message: 'db down' } })
        const hit = db[table].filter((r) => tests.every((t) => t(r))).slice(0, max)
        if (patch) hit.forEach((r) => Object.assign(r, patch))
        ok({ data: hit.map((r) => ({ ...r })), error: null })
      },
    }
    return q
  }
  const storage = {
    from: (bucket: string) => {
      expect(bucket).toBe('verification-docs')
      return {
        remove: async (paths: string[]) => {
          if (opts.removeFails) return { data: null, error: { message: 'storage down' } }
          paths.forEach((p) => files.delete(p))
          opts.duringRemove?.()
          return { data: [], error: null }
        },
        list: async (folder: string) => ({
          data: [...files]
            .filter((f) => f.startsWith(`${folder}/`))
            .map((f) => ({ name: f.slice(folder.length + 1) })),
          error: null,
        }),
      }
    },
  }
  return { client: { from, storage } as never, db, files }
}

const claim = (n: number, over: Partial<Row> = {}): Row => ({
  id: id(n),
  status: 'approved',
  reviewed_at: OLD,
  updated_at: OLD,
  claimant_user_id: 'me',
  verification_email: 'me@example.com',
  verification_phone: '404 555 0100',
  notes: 'call me',
  verification_doc_paths: [claimDoc(n)],
  ...over,
})
const page = (n: number, over: Partial<Row> = {}): Row => ({
  id: id(n),
  verification_status: 'verified',
  verification_reviewed_at: OLD,
  owner_user_id: 'me',
  verification_docs: [pageDoc(n, n + 2000)],
  ...over,
})
const booking = (n: number, over: Partial<Row> = {}): Row => ({
  id: id(n),
  requester_user_id: 'me',
  requester_name: 'Jordan',
  requester_email: 'me@example.com',
  requester_phone: '404 555 0100',
  note: 'window seat',
  status: 'pending',
  party_size: 2,
  ...over,
})

describe('which files may be deleted', () => {
  it("takes only files in the page's own folder", () => {
    const mine = pageDoc(1, 5)
    expect(
      listingDocumentPaths(id(1), [
        mine,
        pageDoc(2, 5),
        claimDoc(3),
        `listings/${id(1)}/verification/../../${id(2)}/verification/${id(5)}.pdf`,
        'someone/receipt.jpg',
      ])
    ).toEqual([mine])
    expect(listingDocumentPaths(id(1), null)).toEqual([])
  })

  it('takes only claim files for a claim', () => {
    expect(claimDocumentPaths([claimDoc(1), pageDoc(2, 5), 'claims/x/y.pdf'])).toEqual([claimDoc(1)])
  })
})

describe('purgeOldOwnershipDocuments', () => {
  it('counts 12 months back', () => {
    expect(documentCutoff(NOW)).toBe('2027-01-15T09:00:00.000Z')
  })

  it('deletes documents decided just over 12 months ago, and keeps the rows', async () => {
    const w = world({
      claims: [claim(1), claim(2, { status: 'rejected' })],
      listings: [
        page(3),
        page(4, { verification_status: 'rejected' }),
        page(5, { verification_status: 'none' }),
      ],
    })
    expect(await purgeOldOwnershipDocuments(w.client, NOW)).toMatchObject({ claims: 2, listings: 3 })
    expect(w.files.size).toBe(0)
    expect(w.db.claims.map((c) => [c.status, c.verification_doc_paths, c.verification_email])).toEqual([
      ['approved', null, 'me@example.com'],
      ['rejected', null, 'me@example.com'],
    ])
    expect(w.db.listings.map((l) => [l.verification_status, l.verification_docs])).toEqual([
      ['verified', null],
      ['rejected', null],
      ['none', null],
    ])
  })

  it('keeps documents decided just under 12 months ago', async () => {
    const w = world({
      claims: [claim(1, { reviewed_at: RECENT })],
      listings: [page(2, { verification_reviewed_at: RECENT })],
    })
    expect(await purgeOldOwnershipDocuments(w.client, NOW)).toMatchObject({ claims: 0, listings: 0 })
    expect(w.files.size).toBe(2)
  })

  it('keeps every document still waiting, however old', async () => {
    const w = world({
      claims: [claim(1, { status: 'pending', reviewed_at: null }), claim(2, { status: 'under_review' })],
      // Sent in again after an old decision: the old date is still on the page.
      listings: [
        page(3, { verification_status: 'pending' }),
        page(4, { verification_status: 'under_review', verification_reviewed_at: null }),
      ],
    })
    expect(await purgeOldOwnershipDocuments(w.client, NOW)).toMatchObject({ claims: 0, listings: 0 })
    expect(w.files.size).toBe(4)
  })

  it('counts a claim the person took back from when they took it back', async () => {
    const w = world({
      claims: [
        claim(1, { status: 'withdrawn', reviewed_at: null }),
        claim(2, { status: 'withdrawn', reviewed_at: null, updated_at: RECENT }),
      ],
    })
    expect(await purgeOldOwnershipDocuments(w.client, NOW)).toMatchObject({ claims: 1 })
    expect([...w.files]).toEqual([claimDoc(2)])
  })

  it('leaves the row pointing at its file when the delete fails', async () => {
    const w = world({ listings: [page(1)] }, { removeFails: true })
    await expect(purgeOldOwnershipDocuments(w.client, NOW)).rejects.toThrow('storage down')
    expect(w.db.listings[0]!.verification_docs).toHaveLength(1)
  })

  it('never clears a new request sent in while it runs', async () => {
    const row = page(1)
    const next = [pageDoc(1, 77)]
    const w = world(
      { listings: [row] },
      { duringRemove: () => Object.assign(row, { verification_status: 'pending', verification_docs: next }) }
    )
    expect(await purgeOldOwnershipDocuments(w.client, NOW)).toMatchObject({ listings: 0 })
    expect(row.verification_docs).toEqual(next)
  })

  it("never deletes another page's file that a row points at", async () => {
    const theirs = pageDoc(9, 90)
    const w = world({ listings: [page(1, { verification_docs: [theirs] })] })
    await purgeOldOwnershipDocuments(w.client, NOW)
    expect([...w.files]).toEqual([theirs])
  })
})

describe('clearPrivateRecords', () => {
  it("removes this person's documents and details, and nobody else's", async () => {
    const other = {
      claims: claim(2, { claimant_user_id: 'you' }),
      listings: page(4, { owner_user_id: 'you' }),
      booking_requests: booking(6, { requester_user_id: 'you' }),
    }
    const before = structuredClone(other)
    const w = world(
      {
        claims: [claim(1, { status: 'pending', reviewed_at: null }), other.claims],
        listings: [page(3, { verification_status: 'pending' }), other.listings],
        booking_requests: [booking(5), other.booking_requests],
      },
      // Uploaded for the person's page, and never sent.
      { extraFiles: [pageDoc(3, 88)] }
    )
    await clearPrivateRecords(w.client, 'me')

    expect([...w.files].sort()).toEqual([claimDoc(2), pageDoc(4, 2004)].sort())
    expect(w.db.claims[0]).toMatchObject({
      status: 'pending',
      verification_doc_paths: null,
      verification_email: null,
      verification_phone: null,
      notes: null,
    })
    expect(w.db.listings[0]!.verification_docs).toBeNull()
    const cleared = w.db.booking_requests[0]!
    expect(cleared).toMatchObject({ requester_phone: null, note: null, status: 'pending', party_size: 2 })
    expect(JSON.stringify(cleared)).not.toMatch(/Jordan|me@example/)
    expect(isDeletedRequester(cleared as never)).toBe(true)
    expect({
      claims: w.db.claims[1],
      listings: w.db.listings[1],
      booking_requests: w.db.booking_requests[1],
    }).toEqual(before)
  })

  it("uses a placeholder the table's own rules accept", async () => {
    const w = world({ booking_requests: [booking(1)] })
    await clearPrivateRecords(w.client, 'me')
    const { requester_name, requester_email } = w.db.booking_requests[0] as unknown as Record<string, string>
    expect(requester_name!.trim().length).toBeGreaterThan(0)
    expect(requester_email).toMatch(/^.+@.+\.invalid$/)
  })

  it('stops when a file or a row cannot be cleared', async () => {
    await expect(
      clearPrivateRecords(world({ claims: [claim(1)] }, { removeFails: true }).client, 'me')
    ).rejects.toThrow('storage down')
    for (const table of ['claims', 'listings', 'booking_requests']) {
      const w = world({ listings: [page(3)] }, { updateFails: table })
      await expect(clearPrivateRecords(w.client, 'me')).rejects.toThrow('db down')
    }
  })
})

describe('where it is wired in', () => {
  const src = (p: string) => readFileSync(p, 'utf8')

  it('runs every day with the other sweeps', () => {
    const route = src('app/api/cron/expiry/route.ts')
    expect(route).toContain('results.ownershipDocuments = await purgeOldOwnershipDocuments(supabase, now)')
    expect(route).toContain("failures.push('ownershipDocuments')")
  })

  it('dates both decisions, and a waiting request ended by taking the badge away', () => {
    expect(src('lib/actions/admin/updateVerificationStatus.ts')).toMatch(/^ {6}verification_reviewed_at: now,$/m)
    expect(src('lib/actions/admin/updateTrustTier.ts')).toContain('endsWaitingRequest && { verification_reviewed_at:')
  })

  it('says on the delete screen what goes, and to ask first about community totals', () => {
    const screen = src('components/signed-in/member/SettingsView.tsx')
    expect(screen).not.toMatch(/anonymous/i)
    expect(screen).toContain('Documents you sent to claim or verify a business')
    expect(screen).toContain('Want to Remove Your Community Spending Contributions?')
    expect(screen).toContain('Request removal before continuing')
  })
})
