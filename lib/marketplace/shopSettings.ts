// Shop round 2, 2e: the rules behind Shop Settings (/dashboard/shop/settings).
// Pure, so tests/shop-settings.test.ts pins them; the actions in
// lib/actions/marketplace/shopSettings.ts read and write.

import { formatCartCents } from '@/lib/marketplace/cart/build'
import { dollarsToCents } from '@/lib/marketplace/directorySchema'
import { parseShippingProfileForm, type ShippingProfileInput } from '@/lib/marketplace/sellerSetup'

/** The same limits as the CHECKs in 20270110000000_shop_settings.sql. */
export const SHOP_ABOUT_MAX = 600
export const RETURN_NOTE_MAX = 300
export const VACATION_NOTE_MAX = 200

/** What shoppers read when a shop on vacation left no note. */
export const VACATION_DEFAULT_NOTE = 'This shop is taking a short break. Check back soon.'

/**
 * Optional text from a form: line breaks kept, ends trimmed, blank is null.
 * Too long is an error naming the limit.
 */
export function parseOptionalText(
  raw: unknown,
  max: number,
  what: string
): { ok: true; value: string | null } | { ok: false; error: string } {
  const text = typeof raw === 'string' ? raw.replace(/\r\n?/g, '\n').trim() : ''
  if (text.length > max) return { ok: false, error: `Keep ${what} to ${max} characters or fewer.` }
  return { ok: true, value: text || null }
}

export interface ShippingProfileEdit extends ShippingProfileInput {
  free_over_cents: number | null
}

/** The full profile form: the setup step's fields plus Free Shipping Over. */
export function parseShippingProfileEdit(f: {
  name: string
  base: string
  additional: string
  days_min: string
  days_max: string
  free_over: string
}): { ok: true; profile: ShippingProfileEdit } | { ok: false; error: string } {
  const parsed = parseShippingProfileForm(f)
  if (!parsed.ok) return parsed
  let freeOver: number | null = null
  if (f.free_over.trim() !== '') {
    freeOver = dollarsToCents(f.free_over)
    if (!Number.isFinite(freeOver) || freeOver <= 0) {
      return { ok: false, error: 'Enter a free shipping amount like 50, or leave it blank.' }
    }
  }
  return { ok: true, profile: { ...parsed.profile, free_over_cents: freeOver } }
}

export interface ProfileForSummary {
  base_cents: number
  additional_item_cents: number
  free_over_cents: number | null
  processing_days_min: number
  processing_days_max: number
}

/** One line under a profile's name: cost, extra items, days to ship, free over. */
export function profileSummary(p: ProfileForSummary): string {
  const parts = [p.base_cents === 0 ? 'Free Shipping' : `${formatCartCents(p.base_cents)} First Item`]
  if (p.base_cents > 0 || p.additional_item_cents > 0) {
    parts.push(p.additional_item_cents === 0 ? 'Extra Items Ship Free' : `${formatCartCents(p.additional_item_cents)} Each Extra Item`)
  }
  const days =
    p.processing_days_min === p.processing_days_max
      ? `${p.processing_days_min} ${p.processing_days_min === 1 ? 'Day' : 'Days'}`
      : `${p.processing_days_min} to ${p.processing_days_max} Days`
  parts.push(`Ships in ${days}`)
  if (p.free_over_cents) parts.push(`Free Over ${formatCartCents(p.free_over_cents)}`)
  return parts.join(' · ')
}

export type DeletePlan =
  | { ok: true; moveTo: string | null; newDefault: string | null }
  | { ok: false; error: string }

/**
 * What deleting a profile takes. Products on it (archived ones too: the
 * foreign key holds them) move to the profile the seller picked. A page keeps
 * a default while it has profiles: deleting the default makes the picked
 * profile, or else the first one left, the new default.
 */
export function planProfileDelete(f: {
  profileId: string
  profiles: { id: string; is_default: boolean }[]
  productsUsing: number
  moveTo: string | null
}): DeletePlan {
  const target = f.profiles.find((p) => p.id === f.profileId)
  if (!target) return { ok: false, error: 'That shipping profile is already gone.' }
  const others = f.profiles.filter((p) => p.id !== f.profileId)
  const moveTo = f.moveTo && others.some((p) => p.id === f.moveTo) ? f.moveTo : null
  if (f.productsUsing > 0) {
    if (others.length === 0) {
      return {
        ok: false,
        error: `${f.productsUsing === 1 ? '1 product uses' : `${f.productsUsing} products use`} this profile. Add another shipping profile first, then delete this one.`,
      }
    }
    if (!moveTo) return { ok: false, error: 'Pick the shipping profile its products move to.' }
  }
  const newDefault = target.is_default ? (moveTo ?? others[0]?.id ?? null) : null
  return { ok: true, moveTo: f.productsUsing > 0 ? moveTo : null, newDefault }
}

/** The note shoppers read on a shop that is away. */
export function vacationNote(note: string | null | undefined): string {
  return note?.trim() || VACATION_DEFAULT_NOTE
}
