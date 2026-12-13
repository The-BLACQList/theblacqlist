// =============================================================================
// The daily Proof Photo sweep (ticket 223 + 355), run by /api/cron/expiry
// =============================================================================
// planProofSweep (moderation.ts) decides; this does it:
//   * day 5, nothing sent yet: the reminder email, once;
//   * past the 7 days with no upload: the product is hidden (proof_overdue,
//     no strike) and the seller gets the hidden notice, once. A product
//     already hidden for reports keeps that reason; Dismiss Reports then
//     hides it for the late proof instead (reviewDecisions.ts);
//   * closed 90 days ago: the photo and the row are deleted.
// Each row is its own try, so one bad row doesn't stop the rest.
// =============================================================================

import { revalidatePath } from 'next/cache'

import { sendEmail } from '@/lib/email/resend'
import {
  PROOF_HIDDEN_SUBJECT,
  PROOF_REMINDER_SUBJECT,
  ProofHiddenEmail,
  ProofReminderEmail,
} from '@/lib/email/templates/shop-seller'
import { PROOF_BUCKET, formatNoticeDate, planProofSweep, type ProofRow } from '@/lib/marketplace/moderation'
import { sellerContact } from '@/lib/marketplace/reviewDecisions'
import type { createServiceClient } from '@/lib/supabase/server'

type Service = ReturnType<typeof createServiceClient>

interface SweepRow extends ProofRow {
  product_id: string
  listing_id: string
  storage_path: string | null
}

export interface ProofSweepResult {
  reminded: number
  hidden: number
  purged: number
  failed: number
}

export async function sweepProofRequests(service: Service, now: Date): Promise<ProofSweepResult> {
  const { data, error } = await service
    .from('product_proof_requests')
    .select('id, product_id, listing_id, status, requested_at, due_at, reminded_at, overdue_at, closed_at, storage_path')
    .or('status.eq.requested,closed_at.not.is.null')
  if (error) throw new Error(`proof sweep read failed: ${error.message}`)
  const rows = (data ?? []) as SweepRow[]
  const byId = new Map(rows.map((r) => [r.id, r]))
  const plan = planProofSweep(rows, now)
  const result: ProofSweepResult = { reminded: 0, hidden: 0, purged: 0, failed: 0 }
  const stamp = now.toISOString()

  async function productName(id: string): Promise<string> {
    const { data: p } = await service.from('marketplace_products').select('name').eq('id', id).maybeSingle()
    return p?.name ?? 'your product'
  }

  for (const id of plan.remind) {
    const row = byId.get(id)!
    try {
      const { data: marked } = await service
        .from('product_proof_requests')
        .update({ reminded_at: stamp })
        .eq('id', id)
        .is('reminded_at', null)
        .select('id')
        .maybeSingle()
      if (!marked) continue
      const { email, shopName } = await sellerContact(service, row.listing_id)
      if (email) {
        await sendEmail({
          to: email,
          subject: PROOF_REMINDER_SUBJECT,
          react: ProofReminderEmail({
            productName: await productName(row.product_id),
            shopName,
            dueBy: formatNoticeDate(new Date(row.due_at)),
          }),
        })
      }
      result.reminded++
    } catch (err) {
      result.failed++
      console.error('[cron/expiry] proof reminder failed:', id, err)
    }
  }

  for (const id of plan.overdue) {
    const row = byId.get(id)!
    try {
      const { data: marked } = await service
        .from('product_proof_requests')
        .update({ overdue_at: stamp })
        .eq('id', id)
        .is('overdue_at', null)
        .select('id')
        .maybeSingle()
      if (!marked) continue
      await service
        .from('marketplace_products')
        .update({ hidden_at: stamp, hidden_reason: 'proof_overdue' })
        .eq('id', row.product_id)
        .is('hidden_at', null)
      const { email, shopName } = await sellerContact(service, row.listing_id)
      if (email) {
        await sendEmail({
          to: email,
          subject: PROOF_HIDDEN_SUBJECT,
          react: ProofHiddenEmail({ productName: await productName(row.product_id), shopName }),
        })
      }
      result.hidden++
    } catch (err) {
      result.failed++
      console.error('[cron/expiry] proof overdue failed:', id, err)
    }
  }

  if (result.hidden > 0) {
    // Shop sweep: the hidden items leave the Shop home and departments now,
    // not at the next hourly rebuild. Outside a request this can throw.
    try {
      revalidatePath('/marketplace', 'layout')
    } catch (err) {
      console.error('[cron/expiry] revalidate failed:', err)
    }
  }

  for (const id of plan.purge) {
    const row = byId.get(id)!
    try {
      if (row.storage_path) {
        const { error: removeError } = await service.storage.from(PROOF_BUCKET).remove([row.storage_path])
        if (removeError) throw removeError
      }
      const { error: deleteError } = await service.from('product_proof_requests').delete().eq('id', id)
      if (deleteError) throw deleteError
      result.purged++
    } catch (err) {
      result.failed++
      console.error('[cron/expiry] proof purge failed:', id, err)
    }
  }

  return result
}
