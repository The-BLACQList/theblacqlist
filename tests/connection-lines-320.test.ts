import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import {
  CONNECTION_LABEL,
  OWNER_CONNECTION_LABEL,
  hasAnyOwnLine,
  ownerConnections,
  parseReceiptParam,
  pickYourLine,
  receiptLineHref,
} from '@/lib/spend/your-line'
import {
  GOLD_BRIGHT,
  buildSiloBusinesses,
  colorForBusiness,
  type BusinessListingMeta,
  type SiloBusiness,
} from '@/lib/spend/silo-layout'

// Ticket 320: connection lines for spenders and owners (founder, 2026-12-05).

const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const C = '33333333-3333-4333-8333-333333333333'
const D = '44444444-4444-4444-8444-444444444444'

function read(file: string) {
  return readFileSync(path.resolve(process.cwd(), file), 'utf8')
}

function biz(id: string, over: Partial<SiloBusiness> = {}): SiloBusiness {
  return {
    id,
    name: id,
    href: null,
    level: 'local',
    floorIndex: 1,
    familyIndex: 0,
    linked: false,
    figuresShown: false,
    transactionCount: 0,
    amountCents: 0,
    optedIn: false,
    isYou: false,
    youPending: false,
    isOwned: false,
    ownedPending: false,
    ...over,
  }
}

function listing(): BusinessListingMeta {
  return { name: 'Test', href: '/t', level: 'local', categorySlug: 'food-dining' }
}

describe('labels', () => {
  it('reads "Make the Connection" for shoppers and "See the Connection" for owners', () => {
    expect(CONNECTION_LABEL).toBe('Make the Connection')
    expect(OWNER_CONNECTION_LABEL).toBe('See the Connection')
  })
})

describe('buildSiloBusinesses: owner marks', () => {
  const nodes = [{ entity_id: A, total_amount_cents: 4200, transaction_count: 1 }]
  const listings = { [A]: listing(), [B]: listing(), [C]: listing() }

  it('marks only the ids it is given', () => {
    const out = buildSiloBusinesses({ nodes, listings, publishableIds: new Set() })
    expect(out.every((b) => !b.isOwned && !b.ownedPending)).toBe(true)
  })

  it('marks owned businesses, and a waiting receipt only where nothing is counted yet', () => {
    const out = buildSiloBusinesses({
      nodes,
      listings,
      publishableIds: new Set(),
      ownedIds: new Set([A, B]),
      ownedPendingIds: new Set([A, B, C]),
    })
    const by = new Map(out.map((b) => [b.id, b]))
    expect(by.get(A)).toMatchObject({ isOwned: true, linked: true, ownedPending: false })
    expect(by.get(B)).toMatchObject({ isOwned: true, linked: false, ownedPending: true })
    // A waiting receipt at a business the reader doesn't own marks nothing.
    expect(by.get(C)).toMatchObject({ isOwned: false, ownedPending: false })
  })

  it('ends the owner’s line in gold, like a shopper’s own', () => {
    expect(colorForBusiness(biz(A, { isOwned: true }), 'category')).toBe(GOLD_BRIGHT)
    expect(colorForBusiness(biz(A), 'gold')).not.toBe(GOLD_BRIGHT)
  })
})

describe('pickYourLine with owned businesses', () => {
  it('opens on a named owned business with a line or a receipt waiting', () => {
    const list = [biz(A, { isOwned: true, linked: true }), biz(B, { isOwned: true, ownedPending: true })]
    expect(pickYourLine(list, A)?.id).toBe(A)
    expect(pickYourLine(list, B)?.id).toBe(B)
  })

  it('never opens on an owned business with nothing to show', () => {
    expect(pickYourLine([biz(A, { isOwned: true })], A)).toBeNull()
  })

  it('never opens on someone else’s business, even when the link names it', () => {
    const list = [biz(A, { linked: true }), biz(B, { isOwned: true, ownedPending: true })]
    expect(pickYourLine(list, A)?.id).toBe(B)
  })

  it('prefers the shopper’s own lines, then owned with a line, then owned with one waiting', () => {
    const list = [
      biz(A, { isOwned: true, ownedPending: true }),
      biz(B, { isOwned: true, linked: true }),
      biz(C, { youPending: true }),
      biz(D, { isYou: true, linked: true }),
    ]
    expect(pickYourLine(list, null)?.id).toBe(D)
    expect(pickYourLine(list.slice(0, 3), null)?.id).toBe(C)
    expect(pickYourLine(list.slice(0, 2), null)?.id).toBe(B)
    expect(pickYourLine(list.slice(0, 1), null)?.id).toBe(A)
  })

  it('counts an owner’s line as the reader’s own, for opening on Live', () => {
    expect(hasAnyOwnLine([biz(A, { isOwned: true })])).toBe(false)
    expect(hasAnyOwnLine([biz(A, { isOwned: true, linked: true })])).toBe(true)
    expect(hasAnyOwnLine([biz(A, { isOwned: true, ownedPending: true })])).toBe(true)
    expect(hasAnyOwnLine([biz(A, { youPending: true })])).toBe(true)
  })
})

describe('receiptLineHref', () => {
  const r = { listing_id: A, aggregate_opt_out: false, status: 'pending_review' }

  it('links a waiting or counted receipt that joins the map', () => {
    expect(receiptLineHref(r)).toBe(`/flow-map?you=${A}`)
    expect(receiptLineHref({ ...r, status: 'approved' })).toBe(`/flow-map?you=${A}`)
  })

  it('has no link for one kept out, one with no listing, or one that needs a fix', () => {
    expect(receiptLineHref({ ...r, aggregate_opt_out: true })).toBeNull()
    expect(receiptLineHref({ ...r, listing_id: null })).toBeNull()
    expect(receiptLineHref({ ...r, status: 'rejected' })).toBeNull()
  })
})

describe('parseReceiptParam', () => {
  it('takes a receipt id, lower-cased, and nothing else', () => {
    expect(parseReceiptParam(A.toUpperCase())).toBe(A)
    expect(parseReceiptParam([A, B])).toBe(A)
    for (const v of [undefined, '', '1', `${A}x`, 'drop table', 7]) {
      expect(parseReceiptParam(v)).toBeNull()
    }
  })
})

describe('ownerConnections', () => {
  it('gives one button per page with a receipt that joins the map, in order', () => {
    const out = ownerConnections([
      { listingId: B, listingName: 'Beta', joinsMap: true },
      { listingId: A, listingName: 'Alpha', joinsMap: false },
      { listingId: B, listingName: 'Beta', joinsMap: true },
      { listingId: null, listingName: 'Your page', joinsMap: false },
      { listingId: A, listingName: 'Alpha', joinsMap: true },
    ])
    expect(out).toEqual([
      { listingId: B, listingName: 'Beta', href: `/flow-map?you=${B}` },
      { listingId: A, listingName: 'Alpha', href: `/flow-map?you=${A}` },
    ])
  })

  it('is empty when nothing waiting joins the map', () => {
    expect(ownerConnections([{ listingId: A, listingName: 'Alpha', joinsMap: false }])).toEqual([])
  })
})

describe('the pages', () => {
  it('makes "Make the Connection" the share page’s main button, only when it joins the map', () => {
    const src = read('app/account/receipts/[id]/share/page.tsx')
    expect(src).toContain('lineHref={post.collective ? yourLineHref(post.listingId) : null}')
    const view = read('components/signed-in/member/ReceiptSubpages.tsx')
    expect(view).toMatch(
      /\{lineHref && \(\s*<div>\s*<Link href=\{lineHref\} className=\{BTN_PRIMARY\}>\s*\{CONNECTION_LABEL\}/
    )
    expect(view).not.toContain('See Your Line')
    expect(src).not.toContain('See Your Line')
    // Not Now names the receipt so My Receipts' banner can offer its line.
    expect(src).toContain('`/account/receipts?submitted=true&receipt=${id}`')
  })

  it('offers the line on My Receipts rows and banners, only for the reader’s own receipt', () => {
    const page = read('app/account/receipts/page.tsx')
    expect(page).toContain('lineHref: receiptLineHref(r)')
    expect(page).toContain('receipts.find((r) => r.id === bannerReceiptId)')
    expect(page).toContain(".eq('user_id', user.id)")
    expect(page).toContain('banner={kind ? { kind, lineHref: bannerLineHref } : null}')
    const view = read('components/signed-in/member/ReceiptsView.tsx')
    expect(view).toMatch(/banner\.lineHref \? \(\s*<Link href=\{banner\.lineHref\}/)
    expect(view).toMatch(/\{r\.lineHref && \(\s*<Link href=\{r\.lineHref\}/)
    expect(view.match(/\{CONNECTION_LABEL\}/g)).toHaveLength(2)
    const form = read('components/spend/ReceiptSubmissionForm.tsx')
    expect(form).toContain('`/account/receipts?updated=true&receipt=${editId}`')
  })

  it('reads the owner’s marks only for the signed-in reader', () => {
    const page = read('app/(public)/flow-map/page.tsx')
    expect(page).toContain('ownedListingIds(user.id)')
    expect(page).toContain('listingsWithReceiptsToVerify(user.id, [...ownedIds])')
    expect(page).toMatch(/if \(user\) \{[\s\S]*ownedListingIds\(user\.id\)/)
    expect(page).toContain('ownedPendingIds,')
  })

  it('counts only other people’s receipts that will join the map as waiting', () => {
    const src = read('lib/dashboard/receiptsToVerify.ts')
    const fn = src.slice(src.indexOf('export async function listingsWithReceiptsToVerify'))
    expect(fn).toContain(".eq('status', 'pending_review')")
    expect(fn).toContain(".eq('aggregate_opt_out', false)")
    expect(fn).toContain(".neq('user_id', ownerId)")
  })

  it('draws the owner’s dashed line and keeps their line bright', () => {
    const scene = read('components/flow-map/silo/SiloScene.tsx')
    expect(scene).toContain('(s.b.youPending || s.b.ownedPending) && !s.b.linked')
    // Ticket 329 wrapped the line; the reader's own line still rests at 0.85.
    expect(scene).toMatch(/s\.b\.isYou \|\| s\.b\.isOwned\s*\?\s*0\.85\s*:\s*rest/)
    expect(scene).toMatch(/REST_LINK = \{ today: 0\.2,/)
  })

  it('gives the owner "See the Connection" on the review page and after Approve, never after Not Ours', () => {
    const page = read('app/dashboard/receipts/page.tsx')
    expect(page).toContain('ownerConnections(receipts)')
    expect(read('components/signed-in/owner/OwnerReceiptsView.tsx')).toContain(
      '{OWNER_CONNECTION_LABEL}'
    )
    const row = read('components/signed-in/owner/OwnerReceiptList.tsx')
    expect(row).toContain('lineHref: receipt.joinsMap ? yourLineHref(receipt.listingId) : undefined')
    expect(row).toMatch(/onDone\(\{ text: `Sent\. We've asked/)
    expect(row).toContain('{OWNER_CONNECTION_LABEL}')
  })
})
