// =============================================================================
// Product photos: the slots, limits, words and codes (tickets 222 and 355)
// =============================================================================
// Founder 2026-12-10 (355): every physical product needs a real Main photo and
// at least 1 more Real photo, then up to 6 Styled images, 8 in all. Each
// variant that looks different needs its own real photo. Styled images may use
// AI for the scene around the item, never for the item itself.
//
// Client-safe: the editor and POST /api/upload both read this file, so they
// say the same thing. The policy itself is
// docs/blacqlist/legal/marketplace/product-photo-policy.md.
// =============================================================================

import type { AiKind } from '@/lib/media/aiGenerators'

export const PRODUCT_PHOTO_SLOTS = ['main', 'real', 'styled'] as const
export type ProductPhotoSlot = (typeof PRODUCT_PHOTO_SLOTS)[number]

export const PRODUCT_PHOTO_STATUSES = ['ok', 'held', 'removed'] as const
export type ProductPhotoStatus = (typeof PRODUCT_PHOTO_STATUSES)[number]

export const SLOT_LABELS: Record<ProductPhotoSlot, string> = {
  main: 'Main Photo',
  real: 'Real Photo',
  styled: 'Styled Image',
}

/** Photos per product, every slot together. */
export const PRODUCT_PHOTOS_MAX = 8
/** Styled images per product. */
export const PRODUCT_STYLED_MAX = 6
/** Real photos (Main included) a physical product needs before it can be sent for review. */
export const PRODUCT_REAL_MIN = 2

export function isPhotoSlot(v: unknown): v is ProductPhotoSlot {
  return typeof v === 'string' && (PRODUCT_PHOTO_SLOTS as readonly string[]).includes(v)
}

/** Main and Real slots must show the real item. */
export function isRealSlot(slot: ProductPhotoSlot): boolean {
  return slot === 'main' || slot === 'real'
}

/**
 * The tick on each real photo. Bump the version whenever the words change, so
 * every stored tick says which words the seller saw.
 */
export const REAL_PHOTO_CONFIRM_LABEL =
  'This is a real photo of this item. Any edits are limited to crop, light, colour and background cleanup.'
export const REAL_PHOTO_CONFIRM_VERSION = '2026-12-10'

// ─── Upload answers ─────────────────────────────────────────────────────────

export const REAL_CONFIRM_CODE = 'REAL_PHOTO_CONFIRM_REQUIRED'
export const REAL_CONFIRM_ERROR = 'Tick the box to say this is a real photo of this item.'

export const AI_REJECTED_CODE = 'AI_IMAGE_REJECTED'
export const AI_REJECTED_ERROR =
  "This image looks fully AI-made, so it can't show a physical product."

export const AI_NEEDS_SLOT_CODE = 'AI_IMAGE_NEEDS_SLOT'
export const AI_NEEDS_SLOT_TITLE = 'This Looks AI-Edited. Move It to Styled Images?'
export const AI_NEEDS_SLOT_BODY =
  'Main and Real photos show the item as it is. Styled images can use AI for the scene around it. If this is a real photo, choose No and a person will look at it. It stays hidden until then.'

export const PHOTO_LIMIT_CODE = 'PRODUCT_PHOTO_LIMIT'
export const PHOTO_LIMIT_ERROR = `A product can have ${PRODUCT_PHOTOS_MAX} photos. Remove one to add another.`
export const STYLED_LIMIT_ERROR = `A product can have ${PRODUCT_STYLED_MAX} Styled images. Remove one to add another.`

/** Shown under the photos on a physical product. */
export const PHOTO_SET_HINT =
  'Start with a real Main photo, add at least 1 more real photo, then up to 6 Styled images: lifestyle, in use, infographics or size charts.'

export type SlotDecision =
  | { ok: true; reviewStatus: 'ok' | 'held' }
  | { ok: false; code: string; error: string; status: number }

/**
 * What happens to an upload (355's table). `aiKind` is the strongest of the
 * server's own check and the browser's hint. A digital product accepts any
 * verdict: the check is only recorded.
 */
export function decideProductPhoto(args: {
  productKind: 'physical' | 'digital'
  slot: ProductPhotoSlot
  aiKind: AiKind | null
  /** The seller answered No to "Move It to Styled Images?". */
  hold: boolean
  /** The real-photo tick for this photo. */
  confirmed: boolean
}): SlotDecision {
  const { productKind, slot, aiKind, hold, confirmed } = args
  if (productKind === 'digital') return { ok: true, reviewStatus: 'ok' }
  if (aiKind === 'generated') return { ok: false, code: AI_REJECTED_CODE, error: AI_REJECTED_ERROR, status: 422 }
  if (!isRealSlot(slot)) return { ok: true, reviewStatus: 'ok' }
  if (!confirmed) return { ok: false, code: REAL_CONFIRM_CODE, error: REAL_CONFIRM_ERROR, status: 400 }
  if (aiKind === 'edited') {
    return hold
      ? { ok: true, reviewStatus: 'held' }
      : { ok: false, code: AI_NEEDS_SLOT_CODE, error: AI_NEEDS_SLOT_TITLE, status: 422 }
  }
  return { ok: true, reviewStatus: 'ok' }
}

/** The stricter of two AI kinds. A browser hint can only make an upload stricter. */
export function stricterAiKind(a: AiKind | null, b: AiKind | null): AiKind | null {
  if (a === 'generated' || b === 'generated') return 'generated'
  if (a === 'edited' || b === 'edited') return 'edited'
  return null
}

// ─── The publish gate ───────────────────────────────────────────────────────

export interface GatePhoto {
  kind: ProductPhotoSlot
  review_status: ProductPhotoStatus
  real_confirmed_at: string | null
  variant_id: string | null
}

export interface GateVariant {
  id: string
  is_active: boolean
  looks_different: boolean
  label: string
}

/**
 * Why a physical product can't be sent for review yet, or [] when it can.
 * The database checks the same rule (marketplace_product_media_ready), so a
 * photo removed later hides the product as well.
 */
export function photoGateProblems(photos: GatePhoto[], variants: GateVariant[]): string[] {
  const real = photos.filter(
    (p) => isRealSlot(p.kind) && p.review_status === 'ok' && p.real_confirmed_at !== null
  )
  const problems: string[] = []
  if (!real.some((p) => p.kind === 'main')) problems.push('Add a real Main photo.')
  if (real.length < PRODUCT_REAL_MIN) problems.push('Add at least 1 more real photo.')
  for (const v of variants) {
    if (!v.is_active || !v.looks_different) continue
    if (!real.some((p) => p.variant_id === v.id)) problems.push(`Add a real photo of ${v.label}.`)
  }
  return problems
}
