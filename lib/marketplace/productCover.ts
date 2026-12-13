// A product's cover is its first gallery photo (shop sweep H2).
//
// The shop home, department pages, the cart, Cue and checkout read
// marketplace_products.cover_image_url. The 222 editor only ever wrote
// product_images, so a real seller's product showed no picture anywhere but
// its own page. syncProductCover() runs after every product_images write and
// sets the cover to the first photo the gallery would show, by the same rule.

import { resolveMediaPath } from '@/lib/listings/coverImage'
import type { createServiceClient } from '@/lib/supabase/server'

type Service = ReturnType<typeof createServiceClient>

const SLOT_ORDER: Record<string, number> = { main: 0, real: 1, styled: 2 }

/**
 * The gallery: photos the review left showing, Main first, then Real, then
 * Styled, each in the owner's order. On a physical item a Main or Real photo
 * the check tagged as AI-made or AI-edited never shows (ticket 355: an AI
 * scene may be Styled, the item itself never).
 */
export function galleryRows<T extends { kind: string; position: number; review_status: string; provenance: unknown }>(
  rows: readonly T[],
  productKind: 'physical' | 'digital'
): T[] {
  return rows
    .filter((r) => r.review_status === 'ok')
    .filter((r) => {
      if (productKind !== 'physical' || r.kind === 'styled') return true
      const ai = (r.provenance as { kind?: unknown } | null)?.kind
      return ai !== 'generated' && ai !== 'edited'
    })
    .sort((a, b) => (SLOT_ORDER[a.kind] ?? 3) - (SLOT_ORDER[b.kind] ?? 3) || a.position - b.position)
}

/** The public URL prefix of photos stored in listing-media. */
export function ownBucketPrefix(): string {
  return resolveMediaPath('x')!.slice(0, -1)
}

/**
 * Point cover_image_url at the product's first gallery photo. With no photo
 * showing, a cover that was one of our photos is cleared; a cover from
 * somewhere else (a directory import) is left alone. Never throws: a cover
 * that lags is better than a save that fails.
 */
export async function syncProductCover(service: Service, productId: string): Promise<void> {
  try {
    const [{ data: product, error: productError }, { data: images, error: imagesError }] = await Promise.all([
      service.from('marketplace_products').select('product_kind, cover_image_url').eq('id', productId).maybeSingle(),
      service
        .from('product_images')
        .select('kind, position, storage_path, review_status, provenance')
        .eq('product_id', productId),
    ])
    if (productError || imagesError || !product) return
    const kind = product.product_kind === 'digital' ? 'digital' : 'physical'
    const first = galleryRows(images ?? [], kind)[0]
    const current = product.cover_image_url ?? null
    let next: string | null
    if (first) next = resolveMediaPath(first.storage_path)
    else if (current && current.startsWith(ownBucketPrefix())) next = null
    else return
    if (next === current) return
    await service.from('marketplace_products').update({ cover_image_url: next }).eq('id', productId)
  } catch (err) {
    console.error('[productCover] sync failed', productId, err)
  }
}
