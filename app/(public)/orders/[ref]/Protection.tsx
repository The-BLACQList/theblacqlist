import { CASE_KIND_LABEL, type CaseKind } from '@/lib/email/templates/shop-buyer-protection'
import { formatCartCents } from '@/lib/marketplace/cart/build'
import { easternDate, formatShipBy } from '@/lib/marketplace/orders/businessDays'
import { caseWindow, type CaseTiming } from '@/lib/marketplace/orders/cases'
import { grantFiles, selfRefundable } from '@/lib/marketplace/orders/downloads'
import { refundedSoFar } from '@/lib/marketplace/refunds'
import {
  EscalateCaseForm,
  OpenCaseForm,
  RefundDigitalForm,
  WithdrawCaseForm,
} from '@/components/marketplace/orders/ProtectionForms'

// Ticket 228. One part's buyer protection on the order page: its downloads,
// its refunds, its request for help (a case), and the way to open one.

export interface GrantRow {
  id: string
  order_item_id: string
  files: unknown
  download_count: number
  max_downloads: number
  first_download_at: string | null
}

export interface RefundRow {
  id: string
  amount_cents: number
  goods_cents: number
  tax_cents: number
  items: unknown
  status: string
  created_at: string
}

export interface CaseRowView {
  id: string
  kind: CaseKind
  status: string
  buyer_note: string
  seller_note: string | null
  respond_by: string
  escalated_at: string | null
  decision_note: string | null
  buyer_photos: string[]
  created_at: string
}

const day = (iso: string) => formatShipBy(easternDate(new Date(iso)))
const OPEN = ['open', 'seller_responded']
const KINDS: CaseKind[] = ['cancel_request', 'not_received', 'not_as_described']

export function PartProtection({
  publicRef,
  partId,
  timing,
  live,
  digitalLines,
  grants,
  refunds,
  cases,
  now,
  guestToken,
}: {
  publicRef: string
  partId: string
  timing: CaseTiming
  /** The order is paid and not refunded in full. */
  live: boolean
  digitalLines: { id: string; title: string; quantity: number }[]
  grants: GrantRow[]
  refunds: RefundRow[]
  cases: CaseRowView[]
  now: Date
  /** A guest order's link token, for the downloads and the buttons. */
  guestToken?: string
}) {
  const done = refunds.filter((r) => r.status === 'succeeded')
  const units = refundedSoFar(refunds.filter((r) => r.status !== 'failed')).units
  const openCase = cases.find((c) => OPEN.includes(c.status)) ?? null
  const lastClosed = openCase ? null : (cases[0] ?? null)

  const canRefundDigital =
    live &&
    selfRefundable(
      digitalLines.map((l) => ({
        id: l.id,
        quantity: l.quantity,
        first_download_at: grants.find((g) => g.order_item_id === l.id)?.first_download_at ?? null,
      })),
      units,
      timing.paid_at,
      now
    ).length > 0

  const windows = KINDS.map((kind) => ({ kind, w: caseWindow(kind, timing, now) }))
  const allowed = windows.filter((x) => x.w.ok).map((x) => ({ kind: x.kind, label: CASE_KIND_LABEL[x.kind] }))
  const hint = windows.find((x) => !x.w.ok && x.w.opensAt)?.w

  return (
    <div className="mt-4 space-y-4">
      {grants.length > 0 && (
        <div className="rounded-lg bg-off-white p-4" data-testid="order-downloads">
          <p className="font-subhead text-sm font-bold text-brand-black">Your Downloads</p>
          <ul className="mt-2 space-y-2">
            {grants.map((g) => {
              const line = digitalLines.find((l) => l.id === g.order_item_id)
              const closed = (units.get(g.order_item_id) ?? 0) >= (line?.quantity ?? 1)
              const used = g.download_count >= g.max_downloads
              return grantFiles(g.files).map((f) => (
                <li key={`${g.id}-${f.id}`} className="flex flex-wrap items-center justify-between gap-2 font-body text-sm">
                  <span className="text-brand-black">{f.filename}</span>
                  {closed || !live ? (
                    <span className="text-charcoal-soft">Refunded</span>
                  ) : used ? (
                    <span className="text-charcoal-soft">Reached the download limit. Contact us and we&apos;ll reset it.</span>
                  ) : (
                    <a
                      href={`/api/orders/${publicRef}/download/${g.order_item_id}?file=${f.id}${guestToken ? `&t=${guestToken}` : ''}`}
                      className="font-subhead text-sm font-semibold text-amber hover:underline"
                      data-testid="download-link"
                    >
                      Download ({g.download_count} of {g.max_downloads} Used)
                    </a>
                  )}
                </li>
              ))
            })}
          </ul>
          {canRefundDigital && (
            <div className="mt-3 space-y-2">
              <p className="font-body text-xs text-charcoal-soft">
                Changed your mind? Items you haven&apos;t downloaded can be refunded within 3 days of your order.
              </p>
              <RefundDigitalForm partId={partId} guestToken={guestToken} />
            </div>
          )}
        </div>
      )}

      {done.length > 0 && (
        <ul className="space-y-1 font-body text-xs text-charcoal-soft" data-testid="order-refunds">
          {done.map((r) => (
            <li key={r.id}>
              Refunded {formatCartCents(r.amount_cents)} to your card on {day(r.created_at)}, including tax.
            </li>
          ))}
        </ul>
      )}

      {openCase && (
        <div className="space-y-3 rounded-lg border border-amber-gold/40 bg-amber-50/60 p-4" data-testid="order-case">
          <p className="font-subhead text-sm font-bold text-brand-black">Your Request: {CASE_KIND_LABEL[openCase.kind]}</p>
          <p className="font-body text-sm text-charcoal">{openCase.buyer_note}</p>
          {openCase.buyer_photos.length > 0 && (
            <p className="font-body text-xs text-charcoal-soft">
              {openCase.buyer_photos.length} {openCase.buyer_photos.length === 1 ? 'Photo' : 'Photos'} Added
            </p>
          )}
          {openCase.seller_note ? (
            <div className="rounded-md bg-white p-3">
              <p className="font-subhead text-xs font-semibold text-charcoal">The Shop&apos;s Answer</p>
              <p className="mt-1 font-body text-sm text-brand-black">{openCase.seller_note}</p>
            </div>
          ) : (
            !openCase.escalated_at && (
              <p className="font-body text-sm text-charcoal">The shop has until {day(openCase.respond_by)} to answer.</p>
            )
          )}
          {openCase.escalated_at ? (
            <p className="font-body text-sm text-charcoal">Our team is looking at this. We&apos;ll email you our decision.</p>
          ) : (
            (openCase.status === 'seller_responded' || new Date(openCase.respond_by) <= now) && (
              <EscalateCaseForm caseId={openCase.id} guestToken={guestToken} />
            )
          )}
          <WithdrawCaseForm caseId={openCase.id} guestToken={guestToken} />
        </div>
      )}

      {lastClosed && (
        <p className="font-body text-xs text-charcoal-soft" data-testid="order-case-closed">
          Your request ({CASE_KIND_LABEL[lastClosed.kind]}) is closed
          {lastClosed.status === 'resolved_refund' ? ' with a refund' : ''}.
          {lastClosed.decision_note ? ` ${lastClosed.decision_note}` : ''}
        </p>
      )}

      {live && !openCase && (allowed.length > 0 || hint) && (
        <details className="rounded-lg border border-hairline p-4" data-testid="ask-for-help">
          <summary className="cursor-pointer font-subhead text-sm font-semibold text-brand-black">
            Something Wrong? Ask for Help
          </summary>
          <div className="mt-3 space-y-3">
            {hint && !hint.ok && <p className="font-body text-sm text-charcoal">{hint.error}</p>}
            {allowed.length > 0 && <OpenCaseForm partId={partId} kinds={allowed} guestToken={guestToken} />}
          </div>
        </details>
      )}
    </div>
  )
}
