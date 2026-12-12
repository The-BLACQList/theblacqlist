'use server'

import { revalidatePath } from 'next/cache'

import { getAdminSession, writeAuditLog } from '@/lib/admin/guard'
import { decideNoRefund, loadCase, refundCase } from '@/lib/marketplace/orders/cases'
import { submitDisputeEvidence } from '@/lib/marketplace/orders/disputes'
import { UUID } from '@/lib/marketplace/orders/owned'
import { emailRefund } from '@/lib/marketplace/orders/refundEmails'
import { refundSellerOrder, type RefundScope } from '@/lib/marketplace/refunds'
import { createServiceClient } from '@/lib/supabase/server'

// =============================================================================
// The buttons on /admin/marketplace/cases (ticket 228)
// =============================================================================
// Decide a case (refund, with who pays, or no refund), reset a download
// count, send a dispute's evidence to Stripe, and refund a part outside a
// case. Each writes an audit row.
// =============================================================================

export type AdminCaseState = { ok: true; message: string } | { ok: false; error: string } | null

const NO_PERMISSION = 'You do not have permission to perform this action.'
const str = (fd: FormData, k: string) => fd.get(k)?.toString().trim() ?? ''

function refresh() {
  revalidatePath('/admin/marketplace/cases')
  revalidatePath('/admin')
}

function scopeFrom(fd: FormData): RefundScope | { error: string } {
  if (str(fd, 'scope') !== 'amount') return { kind: 'full' }
  const m = /^\$?\s*(\d{1,6})(?:\.(\d{1,2}))?$/.exec(str(fd, 'amount'))
  const cents = m ? Number(m[1]) * 100 + Number((m[2] ?? '0').padEnd(2, '0')) : 0
  if (cents <= 0) return { error: 'Enter the amount before tax, like 12.50.' }
  return { kind: 'amount', goodsCents: cents }
}

/** Refund the shopper (with who pays) or close without a refund. Both sides are emailed. */
export async function decideCaseAction(_prev: AdminCaseState, fd: FormData): Promise<AdminCaseState> {
  const admin = await getAdminSession()
  if (!admin) return { ok: false, error: NO_PERMISSION }
  const caseId = str(fd, 'case_id')
  if (!UUID.test(caseId)) return { ok: false, error: 'Missing case.' }
  const service = createServiceClient()
  const c = await loadCase(service, caseId)
  if (!c) return { ok: false, error: 'Case not found.' }
  const note = str(fd, 'note').slice(0, 2000)
  const decision = str(fd, 'decision')

  if (decision === 'no_refund') {
    const res = await decideNoRefund(service, c, admin.user.id, note)
    if (!res.ok) return { ok: false, error: res.error }
  } else if (decision === 'refund') {
    if (!note) return { ok: false, error: 'Write a short reason. Both sides see it.' }
    const scope = scopeFrom(fd)
    if ('error' in scope) return { ok: false, ...scope }
    const sellerPays = str(fd, 'seller_pays') !== 'false'
    const res = await refundCase(service, c, { by: 'admin', scope, createdBy: admin.user.id, sellerPays, note })
    if (!res.ok) return { ok: false, error: res.error }
  } else {
    return { ok: false, error: 'Pick a decision.' }
  }

  await writeAuditLog({
    adminUserId: admin.user.id,
    action: 'shop_case_decided',
    targetTable: 'order_cases',
    targetId: c.id,
    beforeState: { status: c.status, kind: c.kind },
    afterState: { decision, note, seller_pays: str(fd, 'seller_pays') !== 'false', scope: str(fd, 'scope') || 'full' },
  })
  refresh()
  return { ok: true, message: decision === 'refund' ? 'Refunded. Both Sides Were Emailed.' : 'Closed. Both Sides Were Emailed.' }
}

/** A refund outside a case (a goodwill refund, a fault found by support). */
export async function adminRefundAction(_prev: AdminCaseState, fd: FormData): Promise<AdminCaseState> {
  const admin = await getAdminSession()
  if (!admin) return { ok: false, error: NO_PERMISSION }
  const partId = str(fd, 'seller_order_id')
  if (!UUID.test(partId)) return { ok: false, error: 'Missing order.' }
  const reason = str(fd, 'reason').slice(0, 300)
  if (!reason) return { ok: false, error: 'Add a short reason.' }
  const scope = scopeFrom(fd)
  if ('error' in scope) return { ok: false, ...scope }
  const sellerPays = str(fd, 'seller_pays') !== 'false'

  const service = createServiceClient()
  const { data: part } = await service
    .from('seller_orders')
    .select('id, listing_id, refunded_cents, orders!inner(public_ref, email, profile_id)')
    .eq('id', partId)
    .maybeSingle()
  if (!part) return { ok: false, error: 'Order not found.' }
  const order = part.orders as unknown as { public_ref: string; email: string; profile_id: string | null }

  const r = await refundSellerOrder(service, {
    partId,
    scope,
    source: 'admin',
    reason,
    createdBy: admin.user.id,
    sellerPays,
    requestKey: str(fd, 'request_key') ? `admin:${partId}:${str(fd, 'request_key').slice(0, 64)}` : undefined,
  })
  if (!r.ok) return { ok: false, error: r.error }
  if (r.changed) {
    await emailRefund(service, { partId, listingId: part.listing_id, order, amountCents: r.amountCents, owedCents: r.owedCents })
  }
  await writeAuditLog({
    adminUserId: admin.user.id,
    action: 'shop_admin_refund',
    targetTable: 'seller_orders',
    targetId: partId,
    beforeState: { refunded_cents: part.refunded_cents },
    afterState: { refund_id: r.refundId, amount_cents: r.amountCents, owed_cents: r.owedCents, seller_pays: sellerPays, reason },
  })
  refresh()
  return { ok: true, message: 'Refunded. Both Sides Were Emailed.' }
}

/** Back to 0 of 5 after a fault (digital policy §2). */
export async function resetDownloadsAction(_prev: AdminCaseState, fd: FormData): Promise<AdminCaseState> {
  const admin = await getAdminSession()
  if (!admin) return { ok: false, error: NO_PERMISSION }
  const grantId = str(fd, 'grant_id')
  if (!UUID.test(grantId)) return { ok: false, error: 'Missing download.' }
  const service = createServiceClient()
  const { data: before } = await service.from('download_grants').select('download_count').eq('id', grantId).maybeSingle()
  if (!before) return { ok: false, error: 'Download not found.' }
  const { error } = await service.rpc('reset_download_grant', { p_grant_id: grantId })
  if (error) return { ok: false, error: 'Something went wrong. Please try again.' }
  await writeAuditLog({
    adminUserId: admin.user.id,
    action: 'shop_download_reset',
    targetTable: 'download_grants',
    targetId: grantId,
    beforeState: before,
    afterState: { download_count: 0 },
  })
  refresh()
  return { ok: true, message: 'Downloads Reset.' }
}

/** Send the evidence to Stripe and submit it. One try per dispute. */
export async function submitEvidenceAction(_prev: AdminCaseState, fd: FormData): Promise<AdminCaseState> {
  const admin = await getAdminSession()
  if (!admin) return { ok: false, error: NO_PERMISSION }
  const disputeId = str(fd, 'dispute_id')
  if (!UUID.test(disputeId)) return { ok: false, error: 'Missing dispute.' }
  const summary = str(fd, 'summary').slice(0, 10000)
  if (!summary) return { ok: false, error: 'Write the summary for the bank.' }
  const service = createServiceClient()
  const res = await submitDisputeEvidence(service, { disputeId, summary })
  if (!res.ok) return { ok: false, error: res.error }
  await writeAuditLog({
    adminUserId: admin.user.id,
    action: 'shop_dispute_evidence',
    targetTable: 'order_disputes',
    targetId: disputeId,
    afterState: { submitted: true },
  })
  refresh()
  return { ok: true, message: 'Evidence Sent to the Bank.' }
}
