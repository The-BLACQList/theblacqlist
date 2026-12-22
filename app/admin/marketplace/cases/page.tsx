import { randomUUID } from 'node:crypto'

import type { Metadata } from 'next'

import {
  MK_BODY,
  MK_CARD,
  MK_CARD_TITLE,
  MK_INNER_TITLE,
  MK_INSET,
  MK_LINK,
  MK_META,
  MK_SECTION,
} from '@/components/admin/marketplace/look'
import { OrderSearch } from '@/components/admin/marketplace/OrderSearch'
import { AdminCount, AdminEmpty } from '@/components/admin/AdminKit'
import { TAG_NEW } from '@/components/admin/adminClasses'
import { FOCUS_RING } from '@/components/account/refresh/look'
import { Disclosure } from '@/components/signed-in/kit/Disclosure'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { StatusPill, statusWord } from '@/components/signed-in/kit/StatusPill'
import { requireAdmin } from '@/lib/admin/guard'
import { isFeatureEnabled } from '@/lib/env'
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

const CARD = `rounded-xl border border-charcoal/10 bg-white p-5 ${MK_CARD}`
const H2 = `font-subhead text-base font-semibold text-brand-black ${MK_SECTION}`
/** A section that is one card: its heading is the card's. */
const H2_CARD = `font-subhead text-base font-semibold text-brand-black ${MK_CARD_TITLE}`
const TITLE = `font-subhead text-sm font-bold tracking-normal text-brand-black ${MK_CARD_TITLE}`
const SIDE = `font-subhead text-xs font-semibold tracking-normal text-charcoal ${MK_INNER_TITLE}`
const QUOTE = `mt-1 whitespace-pre-line font-body text-sm text-brand-black ${MK_BODY}`
const SMALL = `font-body text-xs text-charcoal-soft look-new:mt-1 look-new:[overflow-wrap:anywhere] ${MK_META}`
const SUMMARY = `cursor-pointer font-subhead text-sm font-semibold text-brand-black look-new:min-h-11 look-new:content-center look-new:text-base look-new:text-ink ${FOCUS_RING}`

const FULFILMENT_LABELS: Record<string, string> = {
  to_ship: 'To Ship',
  shipped: 'Shipped',
  delivered: 'Delivered',
  canceled: 'Canceled',
  digital_ready: 'Digital',
}

/** What a refund that a shop owes back came from. */
const SOURCE_LABELS: Record<string, string> = {
  case: 'From a Case',
  dispute: 'From a Card Dispute',
  admin: 'Refunded by Our Team',
  seller: 'Refunded by the Shop',
  buyer_digital: 'Digital Refund by the Shopper',
}

/** Today's one line under an empty section; a card of its own in the new look. */
function None({ title, body, plain }: { title: string; body: string; plain: string }) {
  return (
    <AdminEmpty
      heading="h3"
      compact
      title={title}
      body={body}
      plain={plain}
      plainBox=""
      plainBody="font-body text-sm text-charcoal-soft"
    />
  )
}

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

export default async function AdminShopCasesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>
}) {
  await requireAdmin()
  const on = isFeatureEnabled('signedInRefresh')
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
      .select(
        'id, owed_cents, recovered_cents, source, created_at, seller_orders(listings(name), orders(public_ref))'
      )
      .eq('status', 'succeeded')
      .gt('owed_cents', 0)
      .order('created_at', { ascending: false })
      .limit(100),
  ])

  const cases = (caseRows ?? []) as unknown as CaseRow[]
  const toDecide = cases.filter((c) => c.escalated_at)
  const waiting = cases.filter((c) => !c.escalated_at)
  const photos = new Map(
    await Promise.all(
      toDecide.map(async (c) => [c.id, await casePhotoUrls(service, c.buyer_photos)] as const)
    )
  )

  const disputes = (disputeRows ?? []) as unknown as DisputeRow[]
  const openDisputes = disputes.filter((d) => !d.closed_at)
  const closedDisputes = disputes.filter((d) => d.closed_at).slice(0, 10)
  const notePhotos = new Map(
    await Promise.all(
      openDisputes.flatMap((d) =>
        d.order_dispute_notes.map(
          async (n) => [`${d.id}:${n.listing_id}`, await casePhotoUrls(service, n.photos)] as const
        )
      )
    )
  )

  const owed = ((owedRows ?? []) as unknown as OwedRow[]).filter(
    (r) => r.owed_cents > r.recovered_cents
  )

  // One order by its reference: refund outside a case, reset downloads.
  const found = q && PUBLIC_REF_PATTERN.test(q) ? await findOrder(service, q) : null

  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader
        title="Shop Cases and Disputes"
        sub="Requests for help to decide, card disputes, and what shops owe back. Payouts on a part wait while it has an open request or dispute."
        back={{ href: '/admin/marketplace', label: 'Marketplace' }}
        plain={{
          back: 'amber',
          backHover: 'hover:text-light-gold look-new:hover:text-amber',
          title: 'mt-1 font-headline text-2xl text-brand-black',
          sub: 'mt-0.5 font-body text-sm text-charcoal-soft',
        }}
      />

      <CaseFlash />

      <section aria-labelledby="decide-heading" className="space-y-3">
        <h2 id="decide-heading" className={H2}>
          To Decide
          {on && toDecide.length === 0 ? null : <AdminCount n={toDecide.length} />}
        </h2>
        {toDecide.length === 0 && (
          <None
            title="Nothing to Decide"
            body="A request comes here when a shop doesn’t answer in time, or the shopper asks us."
            plain="Nothing to decide."
          />
        )}
        {toDecide.map((c) => (
          <article key={c.id} id={`case-${c.id}`} className={CARD} data-testid="admin-case">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className={TITLE}>
                  {CASE_KIND_LABEL[c.kind]}: {c.seller_orders.orders.public_ref}
                </h3>
                <p className={SMALL}>
                  {c.seller_orders.listings?.name ?? 'Shop'} · {c.seller_orders.orders.email} ·
                  Opened {when(c.created_at)} · Sent to Us {when(c.escalated_at)}
                </p>
              </div>
              <span className={`font-subhead text-xs font-semibold text-charcoal ${TAG_NEW}`}>
                {formatCartCents(leftOf(c.seller_orders))} Left to Refund
              </span>
            </div>
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              <div className={`rounded-lg bg-off-white p-3 ${MK_INSET}`}>
                <h4 className={SIDE}>The Shopper</h4>
                <p className={QUOTE}>{c.buyer_note}</p>
                {(photos.get(c.id) ?? []).length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(photos.get(c.id) ?? []).map((u, i) => (
                      <a
                        key={u}
                        href={u}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={
                          on
                            ? `Shopper Photo ${i + 1}, ${c.seller_orders.orders.public_ref}`
                            : undefined
                        }
                        className={FOCUS_RING}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed links */}
                        <img
                          src={u}
                          alt={`Shopper Photo ${i + 1}`}
                          className="size-20 rounded-md object-cover look-new:size-28 look-new:rounded-lg"
                        />
                      </a>
                    ))}
                  </div>
                )}
              </div>
              <div
                className={`rounded-lg border border-hairline p-3 look-new:border-transparent ${MK_INSET}`}
              >
                <h4 className={SIDE}>The Shop</h4>
                <p className={QUOTE}>
                  {c.seller_note ?? (on ? 'The shop didn’t answer.' : 'No answer.')}
                </p>
              </div>
            </div>
            <div className="mt-4 border-t border-charcoal/10 pt-4">
              <DecideCaseForm
                caseId={c.id}
                leftCents={leftOf(c.seller_orders)}
                cancel={c.kind === 'cancel_request'}
                item={c.seller_orders.orders.public_ref}
              />
            </div>
          </article>
        ))}
        {waiting.length > 0 && (
          <details className={CARD}>
            <summary className={SUMMARY}>
              Waiting on the Shop
              <AdminCount n={waiting.length} />
            </summary>
            <ul
              className={`mt-3 space-y-1 font-body text-sm text-charcoal look-new:space-y-2 ${MK_BODY}`}
            >
              {waiting.map((c) => (
                <li key={c.id} id={`case-${c.id}`}>
                  {c.seller_orders.orders.public_ref} · {c.seller_orders.listings?.name ?? 'Shop'} ·{' '}
                  {CASE_KIND_LABEL[c.kind]} ·{' '}
                  {c.status === 'seller_responded' ? 'Answered' : `Due ${when(c.respond_by)}`}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <section aria-labelledby="disputes-heading" className="space-y-3">
        <h2 id="disputes-heading" className={H2}>
          Card Disputes
          {on && openDisputes.length === 0 ? null : (
            <AdminCount n={openDisputes.length} word=" Open" />
          )}
        </h2>
        {openDisputes.length === 0 && (
          <None
            title="No Open Disputes"
            body="A dispute shows here when a shopper’s bank questions a charge."
            plain="No open disputes."
          />
        )}
        {openDisputes.map((d) => (
          <article key={d.id} className={`${CARD} border-red-200`} data-testid="admin-dispute">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className={TITLE}>
                  {d.orders?.public_ref ?? 'Order'} · {formatCartCents(d.amount_cents)}
                </h3>
                {on ? (
                  <>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <StatusPill
                        status={d.status}
                        kind={d.evidence_submitted_at ? 'plain' : 'waiting'}
                      />
                      <span className={TAG_NEW}>
                        {d.reason ? statusWord(d.reason) : 'No Reason Given'}
                      </span>
                      {d.evidence_due_by && (
                        <span className={TAG_NEW}>Evidence Due {when(d.evidence_due_by)}</span>
                      )}
                    </div>
                    <p className={SMALL}>Stripe Dispute {d.stripe_dispute_id}</p>
                  </>
                ) : (
                  <p className={SMALL}>
                    {d.reason ?? 'No reason given'} · Stripe Status {d.status} ·{' '}
                    {d.stripe_dispute_id}
                    {d.evidence_due_by && ` · Evidence Due ${when(d.evidence_due_by)}`}
                  </p>
                )}
              </div>
            </div>
            <div className="mt-3 space-y-2">
              {d.order_dispute_notes.length === 0 && (
                <p className={`font-body text-sm text-charcoal-soft ${MK_BODY}`}>
                  No shop notes yet.
                </p>
              )}
              {d.order_dispute_notes.map((n) => (
                <div key={n.listing_id} className={`rounded-lg bg-off-white p-3 ${MK_INSET}`}>
                  <h4 className={SIDE}>{n.listings?.name ?? 'Shop'}</h4>
                  <p className={QUOTE}>{n.note}</p>
                  {(notePhotos.get(`${d.id}:${n.listing_id}`) ?? []).map((u, i) => (
                    <a
                      key={u}
                      href={u}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`mr-3 font-subhead text-xs font-semibold text-amber hover:underline ${MK_LINK}`}
                    >
                      Photo {i + 1}
                      <span className="sr-only hidden look-new:inline">
                        , {n.listings?.name ?? 'Shop'}, {d.orders?.public_ref ?? 'Order'}
                      </span>
                    </a>
                  ))}
                </div>
              ))}
            </div>
            <div className="mt-4 border-t border-charcoal/10 pt-4">
              {d.evidence_submitted_at ? (
                <p className={`font-body text-sm text-charcoal ${MK_BODY}`}>
                  Evidence sent {when(d.evidence_submitted_at)}. Waiting on the bank.
                </p>
              ) : (
                <SubmitEvidenceForm
                  disputeId={d.id}
                  item={d.orders?.public_ref ?? 'Order'}
                  draft={`Order ${d.orders?.public_ref ?? ''} was placed on The BLACQList and paid by card. `}
                />
              )}
            </div>
          </article>
        ))}
        {closedDisputes.length > 0 && (
          <details className={CARD}>
            <summary className={SUMMARY}>
              Recently Closed
              <AdminCount n={closedDisputes.length} />
            </summary>
            <ul
              className={`mt-3 space-y-1 font-body text-sm text-charcoal look-new:space-y-2 ${MK_BODY}`}
            >
              {closedDisputes.map((d) => (
                <li key={d.id}>
                  {d.orders?.public_ref ?? 'Order'} · {formatCartCents(d.amount_cents)} ·{' '}
                  {d.outcome === 'won'
                    ? 'Won'
                    : d.outcome === 'lost'
                      ? on
                        ? `Lost · Fee ${formatCartCents(d.fee_cents)}`
                        : `Lost (Fee ${formatCartCents(d.fee_cents)})`
                      : on
                        ? statusWord(d.status)
                        : d.status}{' '}
                  · {when(d.closed_at)}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <section aria-labelledby="owed-heading" className={CARD}>
        <h2 id="owed-heading" className={H2_CARD}>
          Owed Back by Shops
        </h2>
        <p className={`mt-1 font-body text-xs text-charcoal-soft look-new:max-w-prose ${MK_BODY}`}>
          Refunds given after the payout went out, beyond what we could reverse. Taken from the
          shop&apos;s next payout.
        </p>
        {owed.length === 0 ? (
          <p className={`mt-3 font-body text-sm text-charcoal-soft ${MK_BODY}`}>Nothing owed.</p>
        ) : (
          <ul
            className={`mt-3 divide-y divide-hairline font-body text-sm ${MK_BODY}`}
            data-testid="admin-owed"
          >
            {owed.map((r) => (
              <li key={r.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span className="text-brand-black">
                  {r.seller_orders?.listings?.name ?? 'Shop'} ·{' '}
                  {r.seller_orders?.orders.public_ref ?? ''} ·{' '}
                  {on ? (SOURCE_LABELS[r.source] ?? statusWord(r.source)) : r.source}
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
        <h2 id="order-heading" className={H2_CARD}>
          One Order: Refund or Reset Downloads
        </h2>
        <OrderSearch q={rawQ ?? ''} placeholder="BQ-XXXXXXXX" className="mt-3" />
        {q && !found && (
          <p className={`mt-3 font-body text-sm text-charcoal-soft ${MK_BODY}`}>
            No order with that reference.
          </p>
        )}
        {found && (
          <div className="mt-4 space-y-4" data-testid="admin-found-order">
            {found.parts.map((p) => (
              <div key={p.id} className="rounded-lg border border-hairline p-4 look-new:rounded-xl">
                <h3
                  className={`font-subhead text-sm font-bold tracking-normal text-brand-black ${MK_INNER_TITLE}`}
                >
                  {p.listings?.name ?? 'Shop'} ·{' '}
                  {on
                    ? (FULFILMENT_LABELS[p.fulfillment_status] ?? statusWord(p.fulfillment_status))
                    : p.fulfillment_status}{' '}
                  · {formatCartCents(leftOf(p))} Left
                </h3>
                {found.grants
                  .filter((g) => g.seller_order_id === p.id)
                  .map((g) => (
                    <div
                      key={g.id}
                      className="mt-2 flex flex-wrap items-center justify-between gap-2 font-body text-sm look-new:text-base look-new:text-ink"
                    >
                      <span className="look-new:min-w-0 look-new:[overflow-wrap:anywhere]">
                        {grantFiles(g.files)
                          .map((f) => f.filename)
                          .join(', ')}{' '}
                        · {g.download_count} of {g.max_downloads} Used
                      </span>
                      {g.download_count > 0 && (
                        <ResetDownloadsForm
                          grantId={g.id}
                          item={`${p.listings?.name ?? 'Shop'}, ${q}`}
                        />
                      )}
                    </div>
                  ))}
                {leftOf(p) > 0 &&
                  p.fulfillment_status !== 'canceled' &&
                  (on ? (
                    <div className="mt-2">
                      <Disclosure label="Refund This Part" item={p.listings?.name ?? 'Shop'}>
                        <AdminRefundForm
                          partId={p.id}
                          leftCents={leftOf(p)}
                          requestKey={randomUUID()}
                          item={`${p.listings?.name ?? 'Shop'}, ${q}`}
                        />
                      </Disclosure>
                    </div>
                  ) : (
                    <details className="mt-3">
                      <summary className={SUMMARY}>Refund</summary>
                      <div className="mt-3">
                        <AdminRefundForm
                          partId={p.id}
                          leftCents={leftOf(p)}
                          requestKey={randomUUID()}
                          item={p.listings?.name ?? 'Shop'}
                        />
                      </div>
                    </details>
                  ))}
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
