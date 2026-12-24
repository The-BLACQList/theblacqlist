import type { SupabaseClient } from '@supabase/supabase-js'

/** Founder, 2026-12-24: documents are kept 12 months after we decide. */
export const DOCUMENT_KEEP_MONTHS = 12
export const DOCUMENT_BUCKET = 'verification-docs'

/** Claims, and pages, per run. The rest wait for the next day's run. */
const RUN_LIMIT = 200

type Client = Pick<SupabaseClient, 'from' | 'storage'>

const UUID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}'
const CLAIM_PATH = new RegExp(`^claims/${UUID}/${UUID}\\.[a-z]+$`)
const FILE_NAME = new RegExp(`^${UUID}\\.[a-z]+$`)

/** Where a page's verification documents live. */
export const listingDocumentFolder = (listingId: string) => `listings/${listingId}/verification`

/**
 * Only paths in the shape the upload route writes. An owner can edit
 * `verification_docs` on their own page, so a path is never trusted to say
 * which file to delete: it has to sit in that page's own folder.
 */
export function listingDocumentPaths(listingId: string, paths: readonly string[] | null): string[] {
  const folder = `${listingDocumentFolder(listingId)}/`
  return (paths ?? []).filter((p) => p.startsWith(folder) && FILE_NAME.test(p.slice(folder.length)))
}

export function claimDocumentPaths(paths: readonly string[] | null): string[] {
  return (paths ?? []).filter((p) => CLAIM_PATH.test(p))
}

/** Removes files, or throws. Removing one that is already gone is not an error. */
export async function removeDocuments(supabase: Pick<Client, 'storage'>, paths: string[]): Promise<void> {
  if (paths.length === 0) return
  const { error } = await supabase.storage.from(DOCUMENT_BUCKET).remove(paths)
  if (error) throw new Error(`document delete failed: ${error.message}`)
}

/** Decided before this moment means the documents' time is up. */
export function documentCutoff(now: Date): string {
  const d = new Date(now)
  d.setUTCMonth(d.getUTCMonth() - DOCUMENT_KEEP_MONTHS)
  return d.toISOString()
}

export interface DocumentPurgeResult {
  /** Claims and pages whose documents were deleted. */
  claims: number
  listings: number
  cutoff: string
}

/**
 * Deletes ownership documents 12 months after the decision (ticket 492). The
 * claim, the page and the decision stay. Anything still waiting keeps its
 * documents, however old it is. A claim the person took back was never decided,
 * so its 12 months run from its last change, which is when they took it back.
 *
 * The file goes first and the row is cleared second, one row at a time, so a
 * failed delete leaves a row that still points at its file for the next run.
 */
export async function purgeOldOwnershipDocuments(
  supabase: Client,
  now: Date = new Date()
): Promise<DocumentPurgeResult> {
  const cutoff = documentCutoff(now)
  let claims = 0
  let listings = 0

  for (const [statuses, dateColumn] of [
    [['approved', 'rejected'], 'reviewed_at'],
    [['withdrawn'], 'updated_at'],
  ] as const) {
    const { data, error } = await supabase
      .from('claims')
      .select('id, verification_doc_paths')
      .in('status', statuses)
      .not('verification_doc_paths', 'is', null)
      .lt(dateColumn, cutoff)
      .order(dateColumn, { ascending: true })
      .limit(RUN_LIMIT)
    if (error) throw new Error(`old claim document read failed: ${error.message}`)

    for (const row of (data ?? []) as { id: string; verification_doc_paths: string[] }[]) {
      await removeDocuments(supabase, claimDocumentPaths(row.verification_doc_paths))
      // The same conditions again: a claim moved back to waiting since the
      // read keeps its row as it is.
      const cleared = await supabase
        .from('claims')
        .update({ verification_doc_paths: null })
        .eq('id', row.id)
        .in('status', statuses)
        .lt(dateColumn, cutoff)
        .select('id')
      if (cleared.error) throw new Error(`old claim document clear failed: ${cleared.error.message}`)
      claims += (cleared.data ?? []).length
    }
  }

  // 'none' is a page whose badge was taken away: decided, so its time runs too.
  const decided = ['verified', 'rejected', 'none']
  const { data, error } = await supabase
    .from('listings')
    .select('id, verification_docs')
    .in('verification_status', decided)
    .not('verification_docs', 'is', null)
    .lt('verification_reviewed_at', cutoff)
    .order('verification_reviewed_at', { ascending: true })
    .limit(RUN_LIMIT)
  if (error) throw new Error(`old page document read failed: ${error.message}`)

  for (const row of (data ?? []) as { id: string; verification_docs: string[] }[]) {
    await removeDocuments(supabase, listingDocumentPaths(row.id, row.verification_docs))
    // A new request sent in since the read is 'pending' and keeps its documents.
    const cleared = await supabase
      .from('listings')
      .update({ verification_docs: null })
      .eq('id', row.id)
      .in('verification_status', decided)
      .lt('verification_reviewed_at', cutoff)
      .select('id')
    if (cleared.error) throw new Error(`old page document clear failed: ${cleared.error.message}`)
    listings += (cleared.data ?? []).length
  }

  return { claims, listings, cutoff }
}
