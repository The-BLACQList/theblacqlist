import type { SupabaseClient } from '@supabase/supabase-js'

import { RECEIPT_BUCKET } from '@/lib/spend/receipt-input'

/** Founder, 2026-12-23: a receipt photo is kept 12 months after its review. */
export const RECEIPT_PHOTO_KEEP_MONTHS = 12

/** Photos per run. The rest wait for the next day's run. */
const RUN_LIMIT = 500
const BATCH = 50

const REVIEWED = ['approved', 'rejected']

/** Reviewed before this moment means the photo's time is up. */
export function receiptPhotoCutoff(now: Date): string {
  const d = new Date(now)
  d.setUTCMonth(d.getUTCMonth() - RECEIPT_PHOTO_KEEP_MONTHS)
  return d.toISOString()
}

export interface ReceiptPhotoPurgeResult {
  /** Photos deleted, and their receipts' `file_path` cleared. */
  deleted: number
  cutoff: string
}

/**
 * Deletes receipt photos 12 months after the receipt was approved or declined
 * (ticket 483). The receipt itself stays: amount, date, business and decision
 * are unchanged, so spending totals don't move. A receipt still waiting for
 * review keeps its photo, however old it is.
 *
 * The file goes first and the row is cleared second. If the file can't be
 * deleted the row still points at it, so the next run tries again. The other
 * order could leave a photo in storage that nothing knows about.
 */
export async function purgeOldReceiptPhotos(
  supabase: Pick<SupabaseClient, 'from' | 'storage'>,
  now: Date = new Date()
): Promise<ReceiptPhotoPurgeResult> {
  const cutoff = receiptPhotoCutoff(now)
  const { data, error } = await supabase
    .from('receipt_uploads')
    .select('id, file_path')
    .in('status', REVIEWED)
    .not('file_path', 'is', null)
    .lt('reviewed_at', cutoff)
    .order('reviewed_at', { ascending: true })
    .limit(RUN_LIMIT)
  if (error) throw new Error(`old receipt photo read failed: ${error.message}`)

  const due = (data ?? []) as { id: string; file_path: string }[]
  let deleted = 0
  for (let i = 0; i < due.length; i += BATCH) {
    const batch = due.slice(i, i + BATCH)
    const removed = await supabase.storage.from(RECEIPT_BUCKET).remove(batch.map((r) => r.file_path))
    if (removed.error) {
      throw new Error(`old receipt photo delete failed after ${deleted}: ${removed.error.message}`)
    }
    // The same two conditions again: a receipt sent back in since the read has
    // a new photo and must keep it.
    const cleared = await supabase
      .from('receipt_uploads')
      .update({ file_path: null })
      .in('id', batch.map((r) => r.id))
      .in('status', REVIEWED)
      .lt('reviewed_at', cutoff)
      .select('id')
    if (cleared.error) {
      throw new Error(`old receipt photo clear failed after ${deleted}: ${cleared.error.message}`)
    }
    deleted += (cleared.data ?? []).length
  }
  return { deleted, cutoff }
}
