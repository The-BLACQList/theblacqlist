import { randomUUID } from 'node:crypto'

import type { Metadata } from 'next'
import Link from 'next/link'

import { requireAdmin } from '@/lib/admin/guard'
import { CASE_KIND_LABEL, type CaseKind } from '@/lib/email/templates/shop-buyer-protection'
import { formatCartCents } from '@/lib/marketplace/cart/build'
import { casePhotoUrls } from '@/lib/marketplace/orders/casePhotos'
import { grantFiles } from '@/lib/marketplace/orders/downloads'
import { PUBLIC_REF_PATTERN } from '@/lib/marketplace/orders/publicRef'
import { createServiceClient } from '@/lib/supabase/server'
import {
  AdminRefundForm,
  CaseFlash,
  DecideCaseForm,
  ResetDownloadsForm,
  SubmitEvidenceForm,
} from '@/components/admin/marketplace/CaseForms'

// =============================================================================
// Shop cases and disputes, admin (ticket 228)
// =============================================================================
// Requests for help our team decides (the shop didn't answer in time, or the
// shopper asked after the answer), card disputes with the shops' notes and
// the evidence button, what shops owe back after a refund, and, for one
// order found by its reference, a refund outside a case and the download
// count reset.
// =============================================================================

export const metadata: Metadata = { title: 'Shop Cases' }
export const dynamic = 'force-dynamic'

const CARD = 'rounded-xl border border-charcoal/10 bg-white p-5'
const H2 = 'font-subhead text-base font-semibold text-brand-black'

interface CaseRow {
  id: string
  kind: CaseKind
  status: string
  buyer_note: string
  buyer_photos: string[]
  seller_note: string | null
  respond_by: string
  escalated_at: string | null
  created_at: string
  seller_orders: {
    id: string
    items_cents: number
    shipping_cents: number
    tax_cents: number
    refunded_cents: number
    fulfillment_status: string
    listings: { name: string } | null
    orders: { public_ref: string; email: string }
  }
}

interface DisputeRow {
  id: string
  stripe_dispute_id: string
  amount_cents: number
  fee_cents: number
  reason: string | null
  status: string
  outcome: string | null
  evidence_due_by: string | null
  evidence_submitted_at: string | null
  opened_at: string
  closed_at: string | null
  orders: { public_ref: string; email: string } | null
  order_dispute_notes: { listing_id: string; note: string; photos: string[]; listings: { name: string } | null }[]
}

interface OwedRow {
  id: string
  owed_cents: number
  recovered_cents: number
  source: string
  created_at: string
  seller_orders: { listings: { name: string } | null; orders: { public_ref: string } } | null
}

function when(iso: string | null): string {
  if (!iso) return ''
  return new Date(iso).toLocaleString('en-US', {
    timeZone: 'America/New_York',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

const leftOf = (p: { items_cents: number; shipping_cents: number; tax_cents: number; refunded_cents: number }) =>
  Math.max(0, p.items_cents + p.shipping_cents + p.tax_cents - p.refunded_cents)

export default async function AdminShopCasesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireAdmin()
  const { q: rawQ } = await searchParams
  const q = rawQ?.trim().toUpperCase() ?? ''
  const service = createServiceClient()

  const caseCols =
    'id, kind, status, buyer_note, buyer_photos, seller_note, respond_by, escalated_at, created_at, seller_orders!inner(id, items_cents, shipping_cents, tax_cents, refunded_cents, fulfillment_status, listings(name), orders(public_ref, email))'
  const [{ data: caseRows }, { data: disputeRows }, { data: owedRows }] = await Promise.all([
    service
      .from('order_cases')
      .select(caseCols)
      .in('status', ['open', 'seller_responded'])
      .order('escalated_at', { ascending: true, nullsFirst: false })
      .limit(100),
    service
      .from('order_disputes')
      .select(
        'id, stripe_dispute_id, amount_cents, fee_cents, reason, status, outcome, evidence_due_by, evidence_submitted_at, opened_at, closed_at, orders(public_ref, email), order_dispute_notes(listing_id, note, photos, listings(name))'
      )
      .order('opened_at', { ascending: false })
      .limit(30),
    service
      .from('refunds')
      .select('id, owed_cents, recovered_cents, source, created_at, seller_orders(listings(name), orders(public_ref))')
      .eq('status', 'succeeded')
      .gt('owed_cents', 0)
      .order('created_at', { ascending: false })
      .limit(100),
  ])

  const cases = (caseRows ?? []) as unknown as CaseRow[]
  const toDecide = cases.filter((c) => c.escalated_at)
  const waiting = cases.filter((c) => !c.escalated_at)
  const photos = new Map(
    await Promise.all(toDecide.map(async (c) => [c.id, await casePhotoUrls(service, c.buyer_photos)] as const))
  )

  const disputes = (disputeRows ?? []) as unknown as DisputeRow[]
  const openDisputes = disputes.filter((d) => !d.closed_at)
  const closedDisputes = disputes.filter((d) => d.closed_at).slice(0, 10)
  const notePhotos = new Map(
    await Promise.all(
      openDisputes.flatMap((d) =>
        d.order_dispute_notes.map(async (n) => [`${d.id}:${n.listing_id}`, await casePhotoUrls(service, n.photos)] as const)
      )
    )
  )

  const owed = ((owedRows ?? []) as unknown as OwedRow[]).filter((r) => r.owed_cents > r.recovered_cents)

  // One order by its reference: refund outside a case, reset downloads.
  const found = q && PUBLIC_REF_PATTERN.test(q) ? await findOrder(service, q) : null

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <Link href="/admin/marketplace" className="font-subhead text-sm font-semibold text-amber hover:text-light-gold">
          ← Marketplace
        </Link>
        <h1 className="mt-1 font-headline text-2xl text-brand-black">Shop Cases and Disputes</h1>
        <p className="mt-0.5 font-body text-sm text-charcoal-soft">
          Requests for help to decide, card disputes, and what shops owe back. Payouts on a part wait while it has an
          open request or dispute.
        </p>
      </div>

      <CaseFlash />

      <section aria-labelledby="decide-heading" className="space-y-3">
        <h2 id="decide-heading" className={H2}>
          To Decide ({toDecide.length})
        </h2>
        {toDecide.length === 0 && <p className="font-body text-sm text-charcoal-soft">Nothing to decide.</p>}
        {toDecide.map((c) => (
          <article key={c.id} id={`case-${c.id}`} className={CARD} data-testid="admin-case">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-subhead text-sm font-bold text-brand-black">
                  {CASE_KIND_LABEL[c.kind]}: {c.seller_orders.orders.public_ref}
                </p>
                <p className="font-body text-xs text-charcoal-soft">
                  {c.seller_orders.listings?.name ?? 'Shop'} · {c.seller_orders.orders.email} · Opened {when(c.created_at)}{' '}
                  · Sent to Us {when(c.escalated_at)}
                </p>
              </div>
              <span className="font-subhead text-xs font-semibold text-charcoal">
                {formatCartCents(leftOf(c.seller_orders))} Left to Refund
              </span>
            </div>
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              <div className="rounded-lg bg-off-white p-3">
                <p className="font-subhead text-xs font-semibold text-charcoal">The Shopper</p>
                <p className="mt-1 whitespace-pre-line font-body text-sm text-brand-black">{c.buyer_note}</p>
                {(photos.get(c.id) ?? []).length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(photos.get(c.id) ?? []).map((u, i) => (
                      <a key={u} href={u} target="_blank" rel="noopener noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed links */}
                        <img src={u} alt={`Shopper Photo ${i + 1}`} className="size-20 rounded-md object-cover" />
                      </a>
                    ))}
                  </div>
                )}
              </div>
              <div className="rounded-lg border border-hairline p-3">
                <p className="font-subhead text-xs font-semibold text-charcoal">The Shop</p>
                <p className="mt-1 whitespace-pre-line font-body text-sm text-brand-black">
                  {c.seller_note ?? 'No answer.'}
                </p>
              </div>
            </div>
            <div className="mt-4 border-t border-charcoal/10 pt-4">
              <DecideCaseForm caseId={c.id} leftCents={leftOf(c.seller_orders)} cancel={c.kind === 'cancel_request'} />
            </div>
          </article>
        ))}
        {waiting.length > 0 && (
          <details className={CARD}>
            <summary className="cursor-pointer font-subhead text-sm font-semibold text-brand-black">
              Waiting on the Shop ({waiting.length})
            </summary>
            <ul className="mt-3 space-y-1 font-body text-sm text-charcoal">
              {waiting.map((c) => (
                <li key={c.id} id={`case-${c.id}`}>
                  {c.seller_orders.orders.public_ref} · {c.seller_orders.listings?.name ?? 'Shop'} ·{' '}
                  {CASE_KIND_LABEL[c.kind]} · {c.status === 'seller_responded' ? 'Answered' : `Due ${when(c.respond_by)}`}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <section aria-labelledby="disputes-heading" className="space-y-3">
        <h2 id="disputes-heading" className={H2}>
          Card Disputes ({openDisputes.length} Open)
        </h2>
        {openDisputes.length === 0 && <p className="font-body text-sm text-charcoal-soft">No open disputes.</p>}
        {openDisputes.map((d) => (
          <article key={d.id} className={`${CARD} border-red-200`} data-testid="admin-dispute">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-subhead text-sm font-bold text-brand-black">
                  {d.orders?.public_ref ?? 'Order'} · {formatCartCents(d.amount_cents)}
                </p>
                <p className="font-body text-xs text-charcoal-soft">
                  {d.reason ?? 'No reason given'} · Stripe Status {d.status} · {d.stripe_dispute_id}
                  {d.evidence_due_by && ` · Evidence Due ${when(d.evidence_due_by)}`}
                </p>
              </div>
            </div>
            <div className="mt-3 space-y-2">
              {d.order_dispute_notes.length === 0 && (
                <p className="font-body text-sm text-charcoal-soft">No shop notes yet.</p>
              )}
              {d.order_dispute_notes.map((n) => (
                <div key={n.listing_id} className="rounded-lg bg-off-white p-3">
                  <p className="font-subhead text-xs font-semibold text-charcoal">{n.listings?.name ?? 'Shop'}</p>
                  <p className="mt-1 whitespace-pre-line font-body text-sm text-brand-black">{n.note}</p>
                  {(notePhotos.get(`${d.id}:${n.listing_id}`) ?? []).map((u, i) => (
                    <a
                      key={u}
                      href={u}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mr-3 font-subhead text-xs font-semibold text-amber hover:underline"
                    >
                      Photo {i + 1}
                    </a>
                  ))}
                </div>
              ))}
            </div>
            <div className="mt-4 border-t border-charcoal/10 pt-4">
              {d.evidence_submitted_at ? (
                <p className="font-body text-sm text-charcoal">
                  Evidence sent {when(d.evidence_submitted_at)}. Waiting on the bank.
                </p>
              ) : (
                <SubmitEvidenceForm
                  disputeId={d.id}
                  draft={`Order ${d.orders?.public_ref ?? ''} was placed on The BLACQList and paid by card. `}
                />
              )}
            </div>
          </article>
        ))}
        {closedDisputes.length > 0 && (
          <details className={CARD}>
            <summary className="cursor-pointer font-subhead text-sm font-semibold text-brand-black">
              Recently Closed ({closedDisputes.length})
            </summary>
            <ul className="mt-3 space-y-1 font-body text-sm text-charcoal">
              {closedDisputes.map((d) => (
                <li key={d.id}>
                  {d.orders?.public_ref ?? 'Order'} · {formatCartCents(d.amount_cents)} ·{' '}
                  {d.outcome === 'won' ? 'Won' : d.outcome === 'lost' ? `Lost (Fee ${formatCartCents(d.fee_cents)})` : d.status}{' '}
                  · {when(d.closed_at)}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <section aria-labelledby="owed-heading" className={CARD}>
        <h2 id="owed-heading" className={H2}>
          Owed Back by Shops
        </h2>
        <p className="mt-1 font-body text-xs text-charcoal-soft">
          Refunds given after the payout went out, beyond what we could reverse. Taken from the shop&apos;s next payout.
        </p>
        {owed.length === 0 ? (
          <p className="mt-3 font-body text-sm text-charcoal-soft">Nothing owed.</p>
        ) : (
          <ul className="mt-3 divide-y divide-hairline font-body text-sm" data-testid="admin-owed">
            {owed.map((r) => (
              <li key={r.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span className="text-brand-black">
                  {r.seller_orders?.listings?.name ?? 'Shop'} · {r.seller_orders?.orders.public_ref ?? ''} · {r.source}
                </span>
                <span className="font-semibold text-brand-black">
                  {formatCartCents(r.owed_cents - r.recovered_cents)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="order-heading" className={CARD}>
        <h2 id="order-heading" className={H2}>
          One Order: Refund or Reset Downloads
        </h2>
        <form className="mt-3 flex gap-2" role="search">
          <input
            name="q"
            defaultValue={rawQ ?? ''}
            placeholder="BQ-XXXXXXXX"
            aria-label="Order Reference"
            className="h-10 w-64 rounded-lg border border-charcoal/20 bg-white px-3 font-body text-sm uppercase focus:border-amber-gold focus:outline-none"
          />
          <button
            type="submit"
            className="h-10 rounded-full bg-amber-gold px-5 font-subhead text-sm font-bold text-brand-black hover:bg-light-gold"
          >
            Find
          </button>
        </form>
        {q && !found && <p className="mt-3 font-body text-sm text-charcoal-soft">No order with that reference.</p>}
        {found && (
          <div className="mt-4 space-y-4" data-testid="admin-found-order">
            {found.parts.map((p) => (
              <div key={p.id} className="rounded-lg border border-hairline p-4">
                <p className="font-subhead text-sm font-bold text-brand-black">
                  {p.listings?.name ?? 'Shop'} · {p.fulfillment_status} · {formatCartCents(leftOf(p))} Left
                </p>
                {found.grants
                  .filter((g) => g.seller_order_id === p.id)
                  .map((g) => (
                    <div key={g.id} className="mt-2 flex flex-wrap items-center justify-between gap-2 font-body text-sm">
                      <span>
                        {grantFiles(g.files)
                          .map((f) => f.filename)
                          .join(', ')}{' '}
                        · {g.download_count} of {g.max_downloads} Used
                      </span>
                      {g.download_count > 0 && <ResetDownloadsForm grantId={g.id} />}
                    </div>
                  ))}
                {leftOf(p) > 0 && p.fulfillment_status !== 'canceled' && (
                  <details className="mt-3">
                    <summary className="cursor-pointer font-subhead text-sm font-semibold text-brand-black">Refund</summary>
                    <div className="mt-3">
                      <AdminRefundForm partId={p.id} leftCents={leftOf(p)} requestKey={randomUUID()} />
                    </div>
                  </details>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

async function findOrder(service: ReturnType<typeof createServiceClient>, ref: string) {
  const { data: order } = await service
    .from('orders')
    .select(
      'id, seller_orders(id, items_cents, shipping_cents, tax_cents, refunded_cents, fulfillment_status, listings(name))'
    )
    .eq('public_ref', ref)
    .neq('status', 'pending')
    .maybeSingle()
  if (!order) return null
  const { data: grants } = await service
    .from('download_grants')
    .select('id, seller_order_id, files, download_count, max_downloads')
    .eq('order_id', order.id)
  return {
    parts: order.seller_orders as unknown as {
      id: string
      items_cents: number
      shipping_cents: number
      tax_cents: number
      refunded_cents: number
      fulfillment_status: string
      listings: { name: string } | null
    }[],
    grants: grants ?? [],
  }
}
