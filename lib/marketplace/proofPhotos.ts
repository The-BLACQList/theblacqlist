// =============================================================================
// Proof Photos: the seller's side (ticket 355, built in 223)
// =============================================================================
// When an admin asks, the seller sends one photo of the item next to a
// handwritten note with the shop name and that day's date. It goes to the
// private 'product-proofs' bucket (no storage policies: only the service role
// reads it, and the admin page shows it through a 10 minute signed link). The
// row in product_proof_requests moves to 'uploaded' and a 'proof_uploaded'
// card lands in the review queue.
//
// The photo is re-encoded by prepareImage like every other photo, which drops
// EXIF so a phone's GPS position is never kept. It is deleted 90 days after
// the case closes (the proof sweep in /api/cron/expiry).
// =============================================================================

import { randomUUID } from 'node:crypto'

import { prepareImage } from '@/lib/media/prepareImage'
import { PROOF_BUCKET, PROOF_MAX_BYTES } from '@/lib/marketplace/moderation'
import { ownedProduct, queueProductReview } from '@/lib/marketplace/productImages'
import { createServiceClient } from '@/lib/supabase/server'

type Service = ReturnType<typeof createServiceClient>

export type ProofUploadResult = { ok: true } | { ok: false; error: string }

const NOT_FOUND = 'This request is closed or could not be found.'

export interface OpenProofRequest {
  id: string
  product_id: string
  status: 'requested' | 'uploaded'
  due_at: string
  overdue_at: string | null
  note: string | null
}

/** The seller's open requests, for the Products page. */
export async function openProofRequests(service: Service, productIds: string[]): Promise<OpenProofRequest[]> {
  if (productIds.length === 0) return []
  const { data } = await service
    .from('product_proof_requests')
    .select('id, product_id, status, due_at, overdue_at, note')
    .in('product_id', productIds)
    .in('status', ['requested', 'uploaded'])
  return (data ?? []) as OpenProofRequest[]
}

export async function uploadProofPhoto(args: {
  userId: string
  requestId: string
  bytes: Buffer
  mime: string
}): Promise<ProofUploadResult> {
  if (args.bytes.length === 0) return { ok: false, error: 'Choose a photo first.' }
  if (args.bytes.length > PROOF_MAX_BYTES) return { ok: false, error: 'That photo is over 10 MB. Try a smaller one.' }

  const service = createServiceClient()
  const { data: request } = await service
    .from('product_proof_requests')
    .select('id, product_id, status, queue_item_id')
    .eq('id', args.requestId)
    .maybeSingle()
  if (!request || request.status !== 'requested') return { ok: false, error: NOT_FOUND }
  const product = await ownedProduct(service, args.userId, request.product_id)
  if (!product) return { ok: false, error: NOT_FOUND }

  const prepared = await prepareImage(args.bytes, args.mime)
  if (!prepared.ok) {
    return {
      ok: false,
      error:
        prepared.reason === 'unsupported'
          ? 'Send a JPEG, PNG or WebP photo.'
          : 'That file could not be read as a photo. Try another.',
    }
  }

  const path = `${request.id}/${randomUUID()}.${prepared.ext}`
  const { error: uploadError } = await service.storage
    .from(PROOF_BUCKET)
    .upload(path, prepared.bytes, { contentType: prepared.contentType, upsert: false })
  if (uploadError) return { ok: false, error: 'The upload did not finish. Please try again.' }

  const { data: updated, error } = await service
    .from('product_proof_requests')
    .update({ status: 'uploaded', storage_path: path, uploaded_at: new Date().toISOString() })
    .eq('id', request.id)
    .eq('status', 'requested')
    .select('id')
    .maybeSingle()
  if (error || !updated) {
    await service.storage.from(PROOF_BUCKET).remove([path])
    return { ok: false, error: NOT_FOUND }
  }

  await queueProductReview(service, {
    productId: product.id,
    userId: args.userId,
    priority: 1,
    details: { reason: 'proof_uploaded', proof_request_id: request.id },
  })
  return { ok: true }
}
