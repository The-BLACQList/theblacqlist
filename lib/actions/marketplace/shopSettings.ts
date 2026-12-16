'use server'

// =============================================================================
// Shop Settings actions (Shop round 2, track 2e)
// =============================================================================
// Shipping profiles (add, edit, make default, delete), returns, About This
// Shop and Vacation Mode. Each checks the page through sellerListing() (owner,
// not deleted, Growth or up, selling open), then writes with the service role
// scoped to that page: sellers read seller_accounts under RLS but never write
// it. The logo and banner use the page editor's own actions (setLogo,
// setBanner), so the page and the Shop share one of each.
// =============================================================================

import { revalidatePath } from 'next/cache'

import { sellerListing } from '@/lib/marketplace/sellerAccess'
import { RETURN_POLICIES, type ReturnPolicy } from '@/lib/marketplace/sellerSetup'
import { insertShippingProfile } from '@/lib/marketplace/shippingProfileInsert'
import {
  RETURN_NOTE_MAX,
  SHOP_ABOUT_MAX,
  VACATION_NOTE_MAX,
  parseOptionalText,
  parseShippingProfileEdit,
  planProfileDelete,
} from '@/lib/marketplace/shopSettings'
import { createServiceClient } from '@/lib/supabase/server'

export type SettingsState = { ok: true; message: string } | { error: string } | null

const SOMETHING_WRONG = 'Something went wrong. Please try again.'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const str = (fd: FormData, k: string) => fd.get(k)?.toString() ?? ''

function done(slug: string | null, message: string, shopWide = false): SettingsState {
  revalidatePath('/dashboard/shop/settings')
  revalidatePath('/dashboard/shop')
  revalidatePath('/dashboard/sell')
  if (slug) revalidatePath(`/vendors/${slug}`)
  // Vacation Mode takes every item in the shop on or off the Shop.
  if (shopWide) revalidatePath('/marketplace', 'layout')
  return { ok: true, message }
}

function profileFields(fd: FormData) {
  return parseShippingProfileEdit({
    name: str(fd, 'name'),
    base: str(fd, 'base'),
    additional: str(fd, 'additional'),
    days_min: str(fd, 'days_min'),
    days_max: str(fd, 'days_max'),
    free_over: str(fd, 'free_over'),
  })
}

/** Adds a shipping profile. The page's first one is its default. */
export async function addShippingProfileAction(_prev: unknown, fd: FormData): Promise<SettingsState> {
  const access = await sellerListing(str(fd, 'listing_id'))
  if (!access.ok) return { error: access.error }
  const parsed = profileFields(fd)
  if (!parsed.ok) return { error: parsed.error }
  const made = await insertShippingProfile(createServiceClient(), access.listing.id, parsed.profile)
  if (!made) return { error: SOMETHING_WRONG }
  return done(access.listing.slug, 'Shipping Profile Added')
}

/** Saves changes to one profile. Products on it use the new costs from now on. */
export async function updateShippingProfileAction(_prev: unknown, fd: FormData): Promise<SettingsState> {
  const access = await sellerListing(str(fd, 'listing_id'))
  if (!access.ok) return { error: access.error }
  const profileId = str(fd, 'profile_id')
  if (!UUID.test(profileId)) return { error: 'That shipping profile is already gone.' }
  const parsed = profileFields(fd)
  if (!parsed.ok) return { error: parsed.error }
  const { data, error } = await createServiceClient()
    .from('shipping_profiles')
    .update(parsed.profile)
    .eq('id', profileId)
    .eq('listing_id', access.listing.id)
    .select('id')
  if (error) return { error: SOMETHING_WRONG }
  if (!data?.length) return { error: 'That shipping profile is already gone.' }
  return done(access.listing.slug, 'Shipping Profile Saved')
}

/** Makes one profile the page's default: new products start on it. */
export async function setDefaultShippingProfileAction(_prev: unknown, fd: FormData): Promise<SettingsState> {
  const access = await sellerListing(str(fd, 'listing_id'))
  if (!access.ok) return { error: access.error }
  const profileId = str(fd, 'profile_id')
  if (!UUID.test(profileId)) return { error: 'That shipping profile is already gone.' }
  const service = createServiceClient()
  const { data: found } = await service
    .from('shipping_profiles')
    .select('id')
    .eq('id', profileId)
    .eq('listing_id', access.listing.id)
    .maybeSingle()
  if (!found) return { error: 'That shipping profile is already gone.' }
  // One default per page (a unique index): clear the old one first.
  const { error: clearError } = await service
    .from('shipping_profiles')
    .update({ is_default: false })
    .eq('listing_id', access.listing.id)
    .eq('is_default', true)
    .neq('id', profileId)
  if (clearError) return { error: SOMETHING_WRONG }
  const { error } = await service
    .from('shipping_profiles')
    .update({ is_default: true })
    .eq('id', profileId)
    .eq('listing_id', access.listing.id)
  if (error) return { error: SOMETHING_WRONG }
  return done(access.listing.slug, 'Default Shipping Profile Set')
}

/** Deletes a profile, moving its products to the one the seller picked. */
export async function deleteShippingProfileAction(_prev: unknown, fd: FormData): Promise<SettingsState> {
  const access = await sellerListing(str(fd, 'listing_id'))
  if (!access.ok) return { error: access.error }
  const profileId = str(fd, 'profile_id')
  if (!UUID.test(profileId)) return { error: 'That shipping profile is already gone.' }
  const listingId = access.listing.id
  const service = createServiceClient()

  const [{ data: profiles, error: profilesError }, { count, error: countError }] = await Promise.all([
    service.from('shipping_profiles').select('id, is_default').eq('listing_id', listingId),
    service
      .from('marketplace_products')
      .select('id', { count: 'exact', head: true })
      .eq('listing_id', listingId)
      .eq('shipping_profile_id', profileId),
  ])
  if (profilesError || countError) return { error: SOMETHING_WRONG }

  const plan = planProfileDelete({
    profileId,
    profiles: profiles ?? [],
    productsUsing: count ?? 0,
    moveTo: str(fd, 'move_to') || null,
  })
  if (!plan.ok) return { error: plan.error }

  if (plan.moveTo) {
    const { error } = await service
      .from('marketplace_products')
      .update({ shipping_profile_id: plan.moveTo })
      .eq('listing_id', listingId)
      .eq('shipping_profile_id', profileId)
    if (error) return { error: SOMETHING_WRONG }
  }
  const { error: deleteError } = await service
    .from('shipping_profiles')
    .delete()
    .eq('id', profileId)
    .eq('listing_id', listingId)
  if (deleteError) return { error: SOMETHING_WRONG }
  if (plan.newDefault) {
    await service.from('shipping_profiles').update({ is_default: true }).eq('id', plan.newDefault).eq('listing_id', listingId)
  }
  return done(access.listing.slug, plan.moveTo ? 'Shipping Profile Deleted. Its Products Moved.' : 'Shipping Profile Deleted')
}

/** The return policy and a note shoppers read under it. */
export async function saveReturnsAction(_prev: unknown, fd: FormData): Promise<SettingsState> {
  const access = await sellerListing(str(fd, 'listing_id'))
  if (!access.ok) return { error: access.error }
  const policy = str(fd, 'return_policy') as ReturnPolicy
  if (!RETURN_POLICIES.includes(policy)) return { error: 'Pick a return policy.' }
  const note = parseOptionalText(fd.get('return_note'), RETURN_NOTE_MAX, 'the return note')
  if (!note.ok) return { error: note.error }
  const { error } = await createServiceClient()
    .from('seller_accounts')
    .upsert({ listing_id: access.listing.id, return_policy: policy, return_note: note.value }, { onConflict: 'listing_id' })
  if (error) return { error: SOMETHING_WRONG }
  return done(access.listing.slug, 'Returns Saved')
}

/** About This Shop, shown on the storefront. */
export async function saveShopAboutAction(_prev: unknown, fd: FormData): Promise<SettingsState> {
  const access = await sellerListing(str(fd, 'listing_id'))
  if (!access.ok) return { error: access.error }
  const about = parseOptionalText(fd.get('shop_about'), SHOP_ABOUT_MAX, 'About This Shop')
  if (!about.ok) return { error: about.error }
  const { error } = await createServiceClient()
    .from('seller_accounts')
    .upsert({ listing_id: access.listing.id, shop_about: about.value }, { onConflict: 'listing_id' })
  if (error) return { error: SOMETHING_WRONG }
  return done(access.listing.slug, 'About This Shop Saved')
}

/**
 * Vacation Mode on or off. On, the shop's items leave the Shop, the cart and
 * checkout (marketplace_product_is_purchasable); orders already placed still
 * need to ship. The note can change while it stays on.
 */
export async function saveVacationAction(_prev: unknown, fd: FormData): Promise<SettingsState> {
  const access = await sellerListing(str(fd, 'listing_id'))
  if (!access.ok) return { error: access.error }
  const on = str(fd, 'vacation_mode') === 'on'
  const note = parseOptionalText(fd.get('vacation_note'), VACATION_NOTE_MAX, 'the away note')
  if (!note.ok) return { error: note.error }
  const service = createServiceClient()
  const { data: current } = await service
    .from('seller_accounts')
    .select('vacation_mode, vacation_started_at')
    .eq('listing_id', access.listing.id)
    .maybeSingle()
  const startedAt = on ? (current?.vacation_mode ? current.vacation_started_at : new Date().toISOString()) : null
  const { error } = await service.from('seller_accounts').upsert(
    {
      listing_id: access.listing.id,
      vacation_mode: on,
      vacation_note: note.value,
      vacation_started_at: startedAt,
    },
    { onConflict: 'listing_id' }
  )
  if (error) return { error: SOMETHING_WRONG }
  return done(access.listing.slug, on ? 'Vacation Mode Is On' : 'Vacation Mode Is Off. Your Items Are Back.', true)
}
