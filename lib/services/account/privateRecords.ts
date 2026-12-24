import type { createServiceClient } from '@/lib/supabase/server'
import { DELETED_REQUESTER } from '@/lib/listings/booking'
import {
  DOCUMENT_BUCKET,
  claimDocumentPaths,
  listingDocumentFolder,
  listingDocumentPaths,
  removeDocuments,
} from '@/lib/services/expiry/ownershipDocuments'

/** Storage lists 100 names unless asked for more. */
const LIST_LIMIT = 1000

/**
 * Removes the private details a deleted account would otherwise leave behind
 * (ticket 492). Claims, booking requests and pages survive the account with
 * the link to the person set to null, so this has to run BEFORE the account is
 * deleted: afterwards nothing says which rows were theirs.
 *
 *   - documents sent to claim or verify a business, file first, then the row
 *   - the email, phone and notes on their claims
 *   - the name, email, phone and note on their booking requests. Name and email
 *     can't be empty in that table, so they get a placeholder nobody can write to
 *
 * Throws on the first failure. The caller keeps the account and asks the person
 * to try again; running it twice is safe.
 */
export async function clearPrivateRecords(
  service: ReturnType<typeof createServiceClient>,
  userId: string
): Promise<void> {
  const pages = await service.from('listings').select('id, verification_docs').eq('owner_user_id', userId)
  if (pages.error) throw new Error(`pages read failed: ${pages.error.message}`)
  for (const page of pages.data ?? []) {
    // The folder too: it can hold a document that was uploaded and never sent.
    const folder = listingDocumentFolder(page.id)
    const listed = await service.storage.from(DOCUMENT_BUCKET).list(folder, { limit: LIST_LIMIT })
    if (listed.error) throw new Error(`document list failed: ${listed.error.message}`)
    const stored = (listed.data ?? []).map((f) => `${folder}/${f.name}`)
    await removeDocuments(service, [
      ...new Set([...stored, ...listingDocumentPaths(page.id, page.verification_docs)]),
    ])
    if (page.verification_docs) {
      const { error } = await service
        .from('listings')
        .update({ verification_docs: null })
        .eq('id', page.id)
      if (error) throw new Error(`page documents clear failed: ${error.message}`)
    }
  }

  const claims = await service
    .from('claims')
    .select('verification_doc_paths')
    .eq('claimant_user_id', userId)
  if (claims.error) throw new Error(`claims read failed: ${claims.error.message}`)
  await removeDocuments(
    service,
    (claims.data ?? []).flatMap((c) => claimDocumentPaths(c.verification_doc_paths))
  )
  const clearedClaims = await service
    .from('claims')
    .update({
      verification_doc_paths: null,
      verification_email: null,
      verification_phone: null,
      notes: null,
    })
    .eq('claimant_user_id', userId)
  if (clearedClaims.error) throw new Error(`claims clear failed: ${clearedClaims.error.message}`)

  const clearedBookings = await service
    .from('booking_requests')
    .update({
      requester_name: DELETED_REQUESTER.name,
      requester_email: DELETED_REQUESTER.email,
      requester_phone: null,
      note: null,
    })
    .eq('requester_user_id', userId)
  if (clearedBookings.error) {
    throw new Error(`booking requests clear failed: ${clearedBookings.error.message}`)
  }
}
