'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getOwnerSession } from '@/lib/dashboard/guard'
import { buildEntityUrl } from '@/lib/listings/url'
import { geocodeAddress } from '@/lib/listings/geocode'
import { checkDescription, checkSocialLinks, SOCIAL_FIELDS } from '@/lib/stripe/planChecks'
import { revalidateOwnerEditors } from '@/lib/dashboard/revalidateEditors'
import { parseWeeklyHours } from '@/lib/listings/hours'
import { markSuggestionUsed } from '@/lib/ai/markUsed'
import { isFoundedYear, isPriceRange } from '@/lib/listings/facts'
import type { WeeklyHours } from '@/types'
import { withWebsiteScheme } from '@/lib/listings/websiteUrl'

export type UpdateListingContentState =
  // Ticket 374: noPin when a street address was saved but could not be placed
  // on the map, so the owner hears about it instead of losing the pin quietly.
  | { success: true; savedAt: string; noPin?: true }
  | { error: string }
  | null

export async function updateListingContentAction(
  _prev: UpdateListingContentState,
  formData: FormData
): Promise<UpdateListingContentState> {
  const owner = await getOwnerSession()
  if (!owner) return { error: 'You must be signed in to edit this page.' }

  const listingId = formData.get('listing_id')?.toString().trim() ?? ''
  if (!listingId) return { error: 'Missing listing ID.' }

  // ── Validate ownership + get slug info for revalidation ──────────────────────
  const supabase = await createClient()

  const { data: listing } = await supabase
    .from('listings')
    .select('id, slug, status, entity_type, city_id, tier, cities(slug)')
    .eq('id', listingId)
    .eq('owner_user_id', owner.user.id)
    .is('deleted_at', null)
    .maybeSingle()

  if (!listing) return { error: 'Listing not found or you do not have permission to edit it.' }

  // ── Collect safe owner-editable listings fields ────────────────────────────
  const listingsUpdate: Record<string, unknown> = {}
  const name = formData.get('name')?.toString().trim()
  const tagline = formData.get('tagline')?.toString().trim()
  const metaTitle = formData.get('meta_title')?.toString().trim()
  const metaDescription = formData.get('meta_description')?.toString().trim()

  if (name !== undefined) {
    if (name.length === 0) return { error: 'Business name cannot be empty.' }
    if (name.length > 200) return { error: 'Business name must be 200 characters or fewer.' }
    listingsUpdate.name = name
  }
  if (tagline !== undefined) {
    if (tagline.length > 140) return { error: 'Tagline must be 140 characters or fewer.' }
    listingsUpdate.tagline = tagline || null
  }
  if (metaTitle !== undefined) {
    if (metaTitle.length > 60) return { error: 'SEO title must be 60 characters or fewer.' }
    listingsUpdate.meta_title = metaTitle || null
  }
  if (metaDescription !== undefined) {
    if (metaDescription.length > 160)
      return { error: 'SEO description must be 160 characters or fewer.' }
    listingsUpdate.meta_description = metaDescription || null
  }

  // The partner switch (ticket 132). A hidden marker says the form sent it, so
  // an unticked box saves as off. Event and job pages don't have one.
  if (formData.get('open_to_partnerships_field') !== null) {
    if (listing.entity_type === 'event' || listing.entity_type === 'job') {
      return { error: 'This kind of page does not have a partnership setting.' }
    }
    listingsUpdate.open_to_partnerships = formData.get('open_to_partnerships') === 'true'
  }

  // Naming in The Collective (tickets 166, 183): whether shoppers' support
  // posts and counted shares may name this business. Same hidden-marker rule.
  if (formData.get('collective_name_opt_in_field') !== null) {
    listingsUpdate.collective_name_opt_in = formData.get('collective_name_opt_in') === 'true'
  }

  // ── Collect listing_details_business fields ────────────────────────────────
  const detailsUpdate: Record<string, unknown> = {}
  // Textareas send "\r\n"; stored as "\n" so paragraph breaks read the same everywhere.
  const description = formData.get('description')?.toString().replace(/\r\n?/g, '\n').trim()
  const phone = formData.get('phone')?.toString().trim()
  const email = formData.get('email')?.toString().trim()
  const websiteUrl = withWebsiteScheme(formData.get('website_url')?.toString().trim())
  const addressLine1 = formData.get('address_line_1')?.toString().trim()
  const addressLine2 = formData.get('address_line_2')?.toString().trim()
  const state = formData.get('state')?.toString().trim()
  const zip = formData.get('zip')?.toString().trim()

  const socialInstagram = formData.get('social_instagram')?.toString().trim()
  const socialFacebook = formData.get('social_facebook')?.toString().trim()
  const socialLinkedin = formData.get('social_linkedin')?.toString().trim()
  const socialTiktok = formData.get('social_tiktok')?.toString().trim()
  const socialYoutube = formData.get('social_youtube')?.toString().trim()
  const socialTwitter = formData.get('social_twitter')?.toString().trim()

  // ── Plan limits (ticket 119). Read what is saved now, so an unchanged
  //    description or link never blocks an unrelated save. ──────────────────
  const socialNext = {
    social_instagram: socialInstagram,
    social_facebook: socialFacebook,
    social_linkedin: socialLinkedin,
    social_tiktok: socialTiktok,
    social_youtube: socialYoutube,
    social_twitter: socialTwitter,
  }
  const touchesSocial = SOCIAL_FIELDS.some((f) => socialNext[f] !== undefined)
  if (description !== undefined || touchesSocial) {
    const { data: current } = await supabase
      .from('listing_details_business')
      .select(
        'description, social_instagram, social_facebook, social_linkedin, social_tiktok, social_youtube, social_twitter'
      )
      .eq('listing_id', listingId)
      .maybeSingle()

    if (description !== undefined) {
      const limitError = checkDescription(listing.tier, description, current?.description)
      if (limitError) return { error: limitError }
    }
    if (touchesSocial) {
      const limitError = checkSocialLinks(listing.tier, socialNext, current, listing.entity_type)
      if (limitError) return { error: limitError }
    }
  }

  if (description !== undefined) detailsUpdate.description = description || null
  if (phone !== undefined) detailsUpdate.phone = phone || null
  if (email !== undefined) {
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { error: 'Please enter a valid email address.' }
    }
    detailsUpdate.email = email || null
  }
  if (websiteUrl !== undefined) {
    if (websiteUrl && !websiteUrl.startsWith('https://')) {
      return { error: 'Website URL must start with https://' }
    }
    detailsUpdate.website_url = websiteUrl || null
  }
  if (addressLine1 !== undefined) detailsUpdate.address_line_1 = addressLine1 || null
  // Geocode on address change so the listing gets a map pin. Failure-tolerant:
  // a null result just means no pin (see lib/listings/geocode.ts).
  let noPin = false
  if (addressLine1 !== undefined) {
    if (addressLine1) {
      const geo = await geocodeAddress({ address: addressLine1, state, zip })
      detailsUpdate.lat = geo?.lat ?? null
      detailsUpdate.lng = geo?.lng ?? null
      noPin = !geo
    } else {
      detailsUpdate.lat = null
      detailsUpdate.lng = null
    }
  }
  if (addressLine2 !== undefined) detailsUpdate.address_line_2 = addressLine2 || null
  if (state !== undefined) detailsUpdate.state = state || null
  if (zip !== undefined) detailsUpdate.zip = zip || null

  const hoursRaw = formData.get('hours')?.toString()
  if (hoursRaw !== undefined) {
    if (!hoursRaw) {
      detailsUpdate.hours = null
    } else {
      let parsed: WeeklyHours | null = null
      try {
        parsed = parseWeeklyHours(JSON.parse(hoursRaw))
      } catch {
        parsed = null
      }
      if (!parsed) return { error: 'Check the times for each open day, then save again.' }
      detailsUpdate.hours = parsed
    }
  }

  // The facts line (ticket 189): year founded, price range, reservations.
  // Business pages only; creators, events and jobs have no facts line.
  const foundedRaw = formData.get('founded_year')?.toString().trim()
  const priceRaw = formData.get('price_range')?.toString().trim()
  const reservationsRaw = formData.get('accepts_reservations')?.toString().trim()
  if (foundedRaw !== undefined || priceRaw !== undefined || reservationsRaw !== undefined) {
    if (['creator', 'event', 'job'].includes(listing.entity_type)) {
      return { error: 'This kind of page does not have a facts line.' }
    }
  }
  if (foundedRaw !== undefined) {
    if (!foundedRaw) {
      detailsUpdate.founded_year = null
    } else {
      const year = /^\d{4}$/.test(foundedRaw) ? Number(foundedRaw) : NaN
      if (!isFoundedYear(year)) {
        return {
          error: `Year founded must be a year from 1800 to ${new Date().getFullYear()}.`,
        }
      }
      detailsUpdate.founded_year = year
    }
  }
  if (priceRaw !== undefined) {
    if (priceRaw && !isPriceRange(priceRaw)) return { error: 'Pick a price range from $ to $$$$.' }
    detailsUpdate.price_range = priceRaw || null
  }
  if (reservationsRaw !== undefined) {
    if (!['', 'true', 'false'].includes(reservationsRaw)) {
      return { error: 'Pick whether you take reservations.' }
    }
    detailsUpdate.accepts_reservations = reservationsRaw === '' ? null : reservationsRaw === 'true'
  }

  for (const [key, val] of [
    ['social_instagram', socialInstagram],
    ['social_facebook', socialFacebook],
    ['social_linkedin', socialLinkedin],
    ['social_tiktok', socialTiktok],
    ['social_youtube', socialYoutube],
    ['social_twitter', socialTwitter],
  ] as const) {
    if (val !== undefined) {
      if (val && !val.startsWith('https://')) {
        return { error: `${key.replace('social_', '')} URL must start with https://` }
      }
      detailsUpdate[key] = val || null
    }
  }

  const hasListingsChanges = Object.keys(listingsUpdate).length > 0
  const hasDetailsChanges = Object.keys(detailsUpdate).length > 0

  if (!hasListingsChanges && !hasDetailsChanges) {
    return { error: 'No changes to save.' }
  }

  const now = new Date().toISOString()

  // ── Write listings table ───────────────────────────────────────────────────
  if (hasListingsChanges) {
    const { error } = await supabase
      .from('listings')
      .update({ ...listingsUpdate, last_edited_by_owner_at: now, updated_by: owner.user.id })
      .eq('id', listingId)
      .eq('owner_user_id', owner.user.id)

    if (error) return { error: 'Failed to save changes. Please try again.' }
  }

  // ── Upsert listing_details_business ────────────────────────────────────────
  if (hasDetailsChanges) {
    const { error } = await supabase
      .from('listing_details_business')
      .upsert({ listing_id: listingId, ...detailsUpdate }, { onConflict: 'listing_id' })

    if (error) return { error: 'Failed to save business details. Please try again.' }
  }

  // ── A suggestion the owner put in with Use this is now saved (ticket 138).
  //    markSuggestionUsed never throws, and its result does not change ours:
  //    the owner's save already succeeded. ─────────────────────────────────
  //    One id per field (the Google card has two), each checked on its own.
  const aiSuggestionIds = [
    ...new Set(
      formData
        .getAll('ai_suggestion_id')
        .map((v) => v.toString().trim())
        .filter(Boolean)
    ),
  ].slice(0, 3)
  for (const suggestionId of aiSuggestionIds) {
    await markSuggestionUsed({
      suggestionId,
      listingId,
      userId: owner.user.id,
      saved: {
        description,
        meta_title: metaTitle,
        meta_description: metaDescription,
      },
    })
  }

  // ── Revalidate the editor route so the just-saved value shows without a hard
  //    reload (the post-action RSC refresh otherwise reads a stale cache). ─────
  revalidateOwnerEditors(listingId)

  // ── Revalidate public page only if listing is published ───────────────────
  if (listing.status === 'published') {
    const citySlug = (listing.cities as { slug: string } | null)?.slug
    if (citySlug && listing.slug) {
      revalidatePath(buildEntityUrl(listing.entity_type, citySlug, listing.slug))
    }
  }

  return noPin ? { success: true, savedAt: now, noPin: true } : { success: true, savedAt: now }
}
