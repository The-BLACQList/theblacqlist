// =============================================================================
// Arranging a product's photos after upload (tickets 222 and 355)
// =============================================================================
// The editor saves the whole photo list at once: order, slot, alt text and
// variant. The rules from 355 still hold here, so a photo can't be dragged
// around what the upload decided:
//
//   * A photo the check tagged as AI stays in Styled. It can't move into Main
//     or Real (on a physical product).
//   * Moving a photo into Main or Real needs the real-photo tick.
//   * A held photo moved to Styled is fine to show as Styled, so it becomes ok.
//   * A photo a person removed is not the seller's to bring back or delete.
//
// Writes use the service role: owners can't update image rows themselves.
// =============================================================================

import { createServiceClient } from '@/lib/supabase/server'
import { ownedProduct, PRODUCT_IMAGE_BUCKET } from '@/lib/marketplace/productImages'
import { syncProductCover } from '@/lib/marketplace/productCover'
import {
  AI_REJECTED_ERROR,
  REAL_CONFIRM_ERROR,
  REAL_PHOTO_CONFIRM_VERSION,
  isRealSlot,
  type ProductPhotoSlot,
} from '@/lib/marketplace/photoPolicy'
import type { PhotoListInput } from '@/lib/marketplace/productSchema'
import type { Database } from '@/lib/supabase/types'

type ImageUpdate = Database['public']['Tables']['product_images']['Update']

export const AI_STAYS_STYLED_ERROR = 'This photo looks AI-made or AI-edited, so it stays in Styled Images.'

type Refusal = { ok: false; error: string }

interface StoredPhoto {
  id: string
  kind: ProductPhotoSlot
  review_status: string
  real_confirmed_at: string | null
  provenance: unknown
}

function aiKindOf(provenance: unknown): string | null {
  const kind = (provenance as { kind?: unknown } | null)?.kind
  return kind === 'generated' || kind === 'edited' ? kind : null
}

/**
 * The update for one photo, or a refusal. Pure, so the rules are tested
 * without a database.
 */
export function photoMove(
  productKind: 'physical' | 'digital',
  stored: Pick<StoredPhoto, 'kind' | 'review_status' | 'real_confirmed_at' | 'provenance'>,
  next: { kind: ProductPhotoSlot; confirmed: boolean },
  userId: string,
  now: string
): { ok: true; update: ImageUpdate } | Refusal {
  if (productKind === 'digital') return { ok: true, update: { kind: next.kind } }

  const ai = aiKindOf(stored.provenance)
  if (isRealSlot(next.kind)) {
    // A held photo staying where it is keeps its place in the queue.
    const unchangedHeld = stored.review_status === 'held' && isRealSlot(stored.kind)
    if (ai === 'generated') return { ok: false, error: AI_REJECTED_ERROR }
    if (ai && !unchangedHeld) return { ok: false, error: AI_STAYS_STYLED_ERROR }
    if (stored.real_confirmed_at) return { ok: true, update: { kind: next.kind } }
    if (!next.confirmed) return { ok: false, error: REAL_CONFIRM_ERROR }
    return {
      ok: true,
      update: {
        kind: next.kind,
        real_confirmed_at: now,
        real_confirmed_by: userId,
        attest_version: REAL_PHOTO_CONFIRM_VERSION,
      },
    }
  }

  // Styled: no tick, and a held photo is fine here.
  return {
    ok: true,
    update: {
      kind: 'styled',
      real_confirmed_at: null,
      real_confirmed_by: null,
      ...(stored.review_status === 'held' ? { review_status: 'ok' } : {}),
    },
  }
}

export async function saveProductPhotos(args: {
  userId: string
  productId: string
  photos: PhotoListInput
}): Promise<{ ok: true } | Refusal> {
  const service = createServiceClient()
  const product = await ownedProduct(service, args.userId, args.productId)
  if (!product) return { ok: false, error: 'Product not found.' }

  const [{ data: stored }, { data: variants }] = await Promise.all([
    service
      .from('product_images')
      .select('id, kind, review_status, real_confirmed_at, provenance')
      .eq('product_id', product.id)
      .neq('review_status', 'removed'),
    service.from('product_variants').select('id').eq('product_id', product.id),
  ])
  const byId = new Map((stored ?? []).map((p) => [p.id, p as StoredPhoto]))
  const variantIds = new Set((variants ?? []).map((v) => v.id))

  // The list must be exactly the photos the product has.
  if (args.photos.length !== byId.size || args.photos.some((p) => !byId.has(p.id))) {
    return { ok: false, error: 'Your photos changed in another window. Reload the page and try again.' }
  }
  if (args.photos.some((p) => p.variant_id && !variantIds.has(p.variant_id))) {
    return { ok: false, error: 'That variant is not on this product.' }
  }

  const now = new Date().toISOString()
  const updates: { id: string; kind: ProductPhotoSlot; row: ImageUpdate }[] = []
  for (const [position, p] of args.photos.entries()) {
    const move = photoMove(product.product_kind, byId.get(p.id)!, p, args.userId, now)
    if (!move.ok) return move
    updates.push({
      id: p.id,
      kind: p.kind,
      // Any save is the owner arranging the photos: the import's suggestion is done.
      row: { ...move.update, alt: p.alt || null, variant_id: p.variant_id, position, suggested_slot: null },
    })
  }

  // One Main at a time (a unique index): move the old one out before the new one in.
  const ordered = [...updates.filter((u) => u.kind !== 'main'), ...updates.filter((u) => u.kind === 'main')]
  for (const u of ordered) {
    const { error } = await service.from('product_images').update(u.row).eq('id', u.id).eq('product_id', product.id)
    if (error) {
      await syncProductCover(service, product.id)
      return { ok: false, error: 'Could not save your photos. Please try again.' }
    }
  }
  await syncProductCover(service, product.id)
  return { ok: true }
}

export async function deleteProductPhoto(args: {
  userId: string
  imageId: string
}): Promise<{ ok: true; productId: string } | Refusal> {
  const service = createServiceClient()
  const { data: photo } = await service
    .from('product_images')
    .select('id, product_id, storage_path, review_status')
    .eq('id', args.imageId)
    .maybeSingle()
  if (!photo || photo.review_status === 'removed' || !(await ownedProduct(service, args.userId, photo.product_id))) {
    return { ok: false, error: 'Photo not found.' }
  }
  const { error } = await service.from('product_images').delete().eq('id', photo.id)
  if (error) return { ok: false, error: 'Could not remove the photo. Please try again.' }
  await syncProductCover(service, photo.product_id)
  await service.storage.from(PRODUCT_IMAGE_BUCKET).remove([photo.storage_path])
  return { ok: true, productId: photo.product_id }
}
