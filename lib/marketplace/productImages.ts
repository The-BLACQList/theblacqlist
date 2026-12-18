// =============================================================================
// Storing a Shop product photo (tickets 222 and 355)
// =============================================================================
// POST /api/upload with media_role=product lands here. The order matters:
//
//   1. The product must be on a page the caller owns.
//   2. Limits: 8 photos, 6 Styled (removed photos don't count).
//   3. The provenance check reads the ORIGINAL bytes, before anything
//      re-encodes them. The browser compresses first, which drops metadata, so
//      it runs the same check on the file the seller picked and sends ai_hint.
//      A hint can only make the answer stricter.
//   4. decideProductPhoto (photoPolicy.ts) says ok, held, or no.
//   5. prepareImage re-encodes, which strips EXIF such as a phone's GPS.
//   6. The row is written with the service role. Owners can't insert image
//      rows themselves (20261223000000), so this is the only way in.
//
// A held photo goes to the moderation queue and stays hidden until a person
// looks at it. Its object sits in the public bucket under a random name, like
// every listing photo; the row is what decides whether it is shown.
// =============================================================================

import { createServiceClient } from '@/lib/supabase/server'
import { prepareImage } from '@/lib/media/prepareImage'
import { provenanceRecord, type ProvenanceRecord } from '@/lib/media/provenance'
import { IMAGE_TOO_SMALL_CODE, tooSmallTip } from '@/lib/media/photoQuality'
import type { AiKind } from '@/lib/media/aiGenerators'
import { SIGNATURE_MISMATCH_CODE, SIGNATURE_MISMATCH_ERROR } from '@/lib/security/file-signature'
import {
  PHOTO_LIMIT_CODE,
  PHOTO_LIMIT_ERROR,
  PRODUCT_PHOTOS_MAX,
  PRODUCT_STYLED_MAX,
  REAL_PHOTO_CONFIRM_VERSION,
  STYLED_LIMIT_ERROR,
  decideProductPhoto,
  isRealSlot,
  stricterAiKind,
  type ProductPhotoSlot,
  type ProductPhotoStatus,
} from '@/lib/marketplace/photoPolicy'

import type { Json } from '@/lib/supabase/types'
import { syncProductCover } from '@/lib/marketplace/productCover'

type Service = ReturnType<typeof createServiceClient>

export const PRODUCT_IMAGE_BUCKET = 'listing-media'

const FORBIDDEN = 'You do not have permission to add photos to this product.'

export type StoreProductImageResult =
  | {
      ok: true
      image: { id: string; storage_path: string; kind: ProductPhotoSlot; review_status: ProductPhotoStatus }
    }
  | { ok: false; error: string; code: string; status: number }

export interface OwnedProduct {
  id: string
  listing_id: string
  product_kind: 'physical' | 'digital'
  review_status?: string
}

/** The product, if the caller owns the page it is on and the page isn't deleted. */
export async function ownedProduct(service: Service, userId: string, productId: string): Promise<OwnedProduct | null> {
  const { data } = await service
    .from('marketplace_products')
    .select('id, listing_id, product_kind, review_status, listings!inner(owner_user_id, deleted_at)')
    .eq('id', productId)
    .maybeSingle()
  const listing = data?.listings as { owner_user_id: string | null; deleted_at: string | null } | null | undefined
  if (!data || !listing || listing.owner_user_id !== userId || listing.deleted_at) return null
  return {
    id: data.id,
    listing_id: data.listing_id,
    product_kind: data.product_kind === 'digital' ? 'digital' : 'physical',
    review_status: data.review_status,
  }
}

/** Puts a held photo, or a whole product, in front of a person. */
export async function queueProductReview(
  service: Service,
  args: { productId: string; userId: string; priority?: number; details: { [key: string]: Json | undefined } }
): Promise<void> {
  await service.from('moderation_queue').insert({
    entity_id: args.productId,
    entity_type: 'product',
    queue_type: 'product_review',
    status: 'pending',
    priority: args.priority ?? 0,
    details: args.details,
    submitted_by: args.userId,
  })
}

export async function storeProductImage(args: {
  userId: string
  productId: string
  slot: ProductPhotoSlot
  /** The real-photo tick for this photo. */
  confirmed: boolean
  /** What the browser's check found on the original file. */
  aiHint: AiKind | null
  /** The seller answered No to "Move It to Styled Images?". */
  hold: boolean
  variantId: string | null
  alt: string | null
  original: Buffer
  /** The browser's declared type. Left out, the type comes from the bytes (Shopify import). */
  mime?: string
  /** Where an imported photo came from (ticket 360). */
  sourceUrl?: string | null
  /** Import auto-fill: where a Styled photo looks like it belongs. Dropped for a photo the AI check tags. */
  suggestedSlot?: 'main' | 'real' | null
}): Promise<StoreProductImageResult> {
  const service = createServiceClient()
  const product = await ownedProduct(service, args.userId, args.productId)
  if (!product) return { ok: false, error: FORBIDDEN, code: 'FORBIDDEN', status: 403 }

  const { data: existing } = await service
    .from('product_images')
    .select('id, kind, position')
    .eq('product_id', product.id)
    .neq('review_status', 'removed')
  const photos = existing ?? []
  if (photos.length >= PRODUCT_PHOTOS_MAX) {
    return { ok: false, error: PHOTO_LIMIT_ERROR, code: PHOTO_LIMIT_CODE, status: 400 }
  }
  if (args.slot === 'styled' && photos.filter((p) => p.kind === 'styled').length >= PRODUCT_STYLED_MAX) {
    return { ok: false, error: STYLED_LIMIT_ERROR, code: PHOTO_LIMIT_CODE, status: 400 }
  }

  if (args.variantId) {
    const { data: variant } = await service
      .from('product_variants')
      .select('id')
      .eq('id', args.variantId)
      .eq('product_id', product.id)
      .maybeSingle()
    if (!variant) return { ok: false, error: 'That variant is not on this product.', code: 'VALIDATION_ERROR', status: 400 }
  }

  // Before prepareImage: re-encoding drops the metadata this reads.
  const record: ProvenanceRecord = provenanceRecord(new Uint8Array(args.original))
  const aiKind = stricterAiKind(record.kind, args.aiHint)
  const provenance = {
    ...record,
    // The browser's hint is kept beside the server's own reading.
    ...(args.aiHint && args.aiHint !== record.kind ? { hint: args.aiHint } : {}),
    verdict: aiKind ? 'ai_tagged' : record.verdict,
    kind: aiKind,
  }

  const decision = decideProductPhoto({
    productKind: product.product_kind,
    slot: args.slot,
    aiKind,
    hold: args.hold,
    confirmed: args.confirmed,
  })
  if (!decision.ok) return { ok: false, error: decision.error, code: decision.code, status: decision.status }

  const prepared = await prepareImage(args.original, args.mime)
  if (!prepared.ok) {
    return prepared.reason === 'mismatch'
      ? { ok: false, error: SIGNATURE_MISMATCH_ERROR, code: SIGNATURE_MISMATCH_CODE, status: 400 }
      : {
          ok: false,
          error: 'We could not read that image. Re-save it as a JPEG or PNG and try again.',
          code: 'INVALID_IMAGE',
          status: 400,
        }
  }
  const small = tooSmallTip('gallery', prepared.width, prepared.height)
  if (small) return { ok: false, error: small, code: IMAGE_TOO_SMALL_CODE, status: 422 }

  const path = `listings/${product.listing_id}/products/${product.id}/${crypto.randomUUID()}.${prepared.ext}`
  const { error: uploadError } = await service.storage
    .from(PRODUCT_IMAGE_BUCKET)
    .upload(path, prepared.bytes, { contentType: prepared.contentType, upsert: false })
  if (uploadError) return { ok: false, error: 'Upload failed.', code: 'UPLOAD_FAILED', status: 500 }

  // A new Main takes the place of the old one, which becomes a Real photo.
  const oldMain = args.slot === 'main' ? photos.find((p) => p.kind === 'main') : undefined
  if (oldMain) await service.from('product_images').update({ kind: 'real' }).eq('id', oldMain.id)

  const ticked = product.product_kind === 'physical' && isRealSlot(args.slot)
  const position = args.slot === 'main' ? -1 : photos.reduce((max, p) => Math.max(max, p.position), -1) + 1
  const { data: row, error: insertError } = await service
    .from('product_images')
    .insert({
      product_id: product.id,
      storage_path: path,
      kind: args.slot,
      review_status: decision.reviewStatus,
      variant_id: args.variantId,
      alt: args.alt,
      position,
      provenance,
      real_confirmed_at: ticked ? new Date().toISOString() : null,
      real_confirmed_by: ticked ? args.userId : null,
      attest_version: ticked ? REAL_PHOTO_CONFIRM_VERSION : null,
      source_url: args.sourceUrl ?? null,
      suggested_slot: args.slot === 'styled' && !aiKind ? (args.suggestedSlot ?? null) : null,
    })
    .select('id, storage_path')
    .single()

  if (insertError || !row) {
    await service.storage.from(PRODUCT_IMAGE_BUCKET).remove([path])
    if (oldMain) await service.from('product_images').update({ kind: 'main' }).eq('id', oldMain.id)
    return { ok: false, error: 'Upload failed. Please try again.', code: 'SERVER_ERROR', status: 500 }
  }

  await syncProductCover(service, product.id)

  if (decision.reviewStatus === 'held') {
    await queueProductReview(service, {
      productId: product.id,
      userId: args.userId,
      details: { reason: 'held_photo', image_id: row.id, ai_kind: aiKind, signal: record.signal },
    })
  } else if (product.review_status === 'approved') {
    // Shop sweep H3: a new photo on a live product shows at once, and a
    // person looks afterwards. One open card per product, however many
    // photos the seller adds.
    const { data: open } = await service
      .from('moderation_queue')
      .select('id')
      .eq('entity_id', product.id)
      .eq('queue_type', 'product_review')
      .eq('status', 'pending')
      .eq('details->>reason', 'new_photo')
      .limit(1)
    if (!open?.length) {
      await queueProductReview(service, {
        productId: product.id,
        userId: args.userId,
        priority: 0,
        details: { reason: 'new_photo', image_id: row.id },
      })
    }
  }

  return {
    ok: true,
    image: { id: row.id, storage_path: row.storage_path, kind: args.slot, review_status: decision.reviewStatus },
  }
}

/** Reads ai_hint from the upload form. Anything else counts as no hint. */
export function parseAiHint(value: string | undefined | null): AiKind | null {
  return value === 'generated' || value === 'edited' ? value : null
}
