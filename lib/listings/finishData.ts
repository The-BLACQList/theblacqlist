import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'
import { ownershipLabelText, type OwnershipLabel } from '@/lib/constants/listing'
import { resolveMediaPath } from '@/lib/listings/coverImage'
import { loadAttributeGroups, loadCategoryNodes, type FacetGroupData } from '@/lib/listings/facets'
import { listingGroups, topCategorySlug } from '@/lib/listings/attributeScope'
import { levelsForCategory, isBusinessLevel, type BusinessLevel } from '@/lib/listings/levels'
import { buildEntityUrl } from '@/lib/listings/url'
import { socialLinksShowOnPage } from '@/lib/stripe/features'
import { toExtraButtons, type ExtraButton } from '@/lib/listings/pageButtons'
import { toAlbumMap } from '@/lib/listings/photoAlbums'
import { toCreativeNear, type CreativeNear } from '@/components/dashboard/FindACreative'

// Everything the finish view needs for one business page (tickets 126 and 129).
// Both mounts call this: /add-business/finish/[listingId] (new mode) and the
// dashboard editor (edit mode), so the two can never drift apart.

export interface FinishDetails {
  description: string | null
  phone: string | null
  email: string | null
  website_url: string | null
  address_line_1: string | null
  address_line_2: string | null
  city_text: string | null
  state: string | null
  zip: string | null
  social_instagram: string | null
  social_facebook: string | null
  social_linkedin: string | null
  social_tiktok: string | null
  social_youtube: string | null
  social_twitter: string | null
  cta_type: string | null
  cta_url: string | null
  cta_label_override: string | null
  hours: Record<string, { open: string; close: string; closed: boolean }> | null
  /** The facts line (ticket 189). */
  founded_year: number | null
  price_range: string | null
  accepts_reservations: boolean | null
}

export interface FinishMedia {
  id: string
  file_path: string
  file_type: string
  alt_text: string | null
  display_order: number | null
  /** Only approved photos show on the page, so only they count toward what shows. */
  is_approved?: boolean | null
}

export interface FinishService {
  id: string
  name: string
  description: string | null
  price_display: string | null
  is_featured: boolean | null
  display_order: number
  group_label?: string | null
}

/** One page video (ticket 105), in the owner's order. */
export interface FinishVideo {
  id: string
  kind: 'embed' | 'file'
  embed_url: string | null
  file_path: string | null
}

export interface FinishData {
  id: string
  name: string
  status: string
  trustTier: string
  entityType: string
  tier: string | null
  /** False when saved social links stay off the public page until Starter. */
  socialsShowOnPage: boolean
  tagline: string | null
  metaTitle: string | null
  metaDescription: string | null
  coverImagePath: string | null
  coverUrl: string | null
  /** `listings.logo_path` (ticket 185): the stored path, and its public address. */
  logoPath: string | null
  logoUrl: string | null
  ownershipLabel: string | null
  categoryName: string | null
  /** Ticket 402: the page's category, and whether it must move (a group or a retired one). */
  categoryId?: string | null
  categoryNeedsMove?: boolean
  locationLabel: string | null
  /** Ticket 403: how the business operates (listings.location_type) and the area it serves. */
  locationType: string | null
  serviceArea: string | null
  /** Ticket 403: a street address that landed on the map. */
  onMap: boolean
  publicUrl: string
  /** The page's city slug, for links that stay local (ticket 300). */
  citySlug: string | null
  /** The page's map point, so Find a Creative looks nearby (ticket 312). */
  near: CreativeNear | null
  details: FinishDetails | null
  media: FinishMedia[]
  /**
   * Photo id → album (ticket 193). Null when the column isn't there yet, so
   * the editor shows no album controls on a database before the migration.
   */
  albums: Record<string, string> | null
  services: FinishService[]
  hoursCount: number
  attributeGroups: FacetGroupData[]
  selectedValueIds: string[]
  /** The page's videos, links and uploads (tickets 105 and 130), in order. */
  videos: FinishVideo[]
  /**
   * The highest paid plan the page has had (listings.peak_tier). With `tier`
   * it decides what a lower plan hides (lib/stripe/downgrade.ts). Null when
   * the page never paid, or the column isn't there yet.
   */
  peakTier: string | null
  links: { id: string; link_type: string; url: string; label: string | null }[]
  faqs: { id: string; question: string; answer: string }[]
  /** Extra buttons beyond the main one (part B), in position order. Empty when the table isn't there yet. */
  buttons: ExtraButton[]
  /**
   * Main level, extras and what the category allows (business levels).
   * Null when the columns aren't there yet (a database before the migration).
   */
  levels: { primary: BusinessLevel; extras: BusinessLevel[]; allowed: BusinessLevel[] } | null
  /** The partner switch (ticket 132). False when the column is not there yet. */
  openToPartnerships: boolean
  /** Named in shoppers' support posts (ticket 183). False when the column is not there yet. */
  collectiveNameOptIn: boolean
}

const DETAIL_COLUMNS = `
  description, phone, email, website_url,
  address_line_1, address_line_2, city_text, state, zip,
  social_instagram, social_facebook, social_linkedin,
  social_tiktok, social_youtube, social_twitter,
  cta_type, cta_url, cta_label_override,
  hours, founded_year, price_range, accepts_reservations, lat, lng
`

/** Days with hours set and not marked closed. */
export function countOpenDays(hours: FinishDetails['hours']): number {
  if (!hours) return 0
  return Object.values(hours).filter((d) => d && !d.closed && d.open && d.close).length
}

/**
 * Load one business-shaped page (business, creative, service provider, vendor)
 * the signed-in owner owns. Returns null when the page does not exist, is
 * deleted, belongs to someone else, or is an event or job (those keep their
 * own editors).
 */
export async function loadFinishData(
  supabase: SupabaseClient,
  listingId: string,
  ownerUserId: string
): Promise<FinishData | null> {
  const { data: row } = await supabase
    .from('listings')
    .select(
      `id, name, slug, status, trust_tier, entity_type, tier, source, tagline,
       meta_title, meta_description, cover_image_path, logo_path, ownership_label,
       location_type, service_area_description,
       category_id, categories!listings_category_id_fkey(name, parent_id, is_active),
       cities!listings_city_id_fkey(slug, name, states!cities_state_id_fkey(code)),
       listing_details_business(${DETAIL_COLUMNS})`
    )
    .eq('id', listingId)
    .eq('owner_user_id', ownerUserId)
    .is('deleted_at', null)
    .maybeSingle()

  if (!row || row.entity_type === 'event' || row.entity_type === 'job') return null

  // Fail-soft reads: a section with no rows (or a table not yet migrated on a
  // branch database) shows empty instead of breaking the page.
  const [
    typeGroups,
    categoryNodes,
    { data: attrRows },
    { data: videoRows },
    { data: linkRows },
    { data: faqRows },
    { data: buttonRows },
    { data: mediaRows },
    { data: serviceRows },
    { data: groupRows },
    { data: levelRow, error: levelError },
    { data: partnerRow },
    { data: albumRows, error: albumError },
  ] = await Promise.all([
    loadAttributeGroups(supabase, row.entity_type),
    loadCategoryNodes(supabase),
    supabase.from('listing_attributes').select('value_id').eq('listing_id', row.id),
    supabase
      .from('listing_videos')
      .select('id, kind, embed_url, file_path')
      .eq('listing_id', row.id)
      .order('position')
      .order('created_at'),
    supabase
      .from('listing_links')
      .select('id, link_type, url, label')
      .eq('listing_id', row.id)
      .order('display_order', { ascending: true }),
    supabase
      .from('listing_faqs')
      .select('id, question, answer')
      .eq('listing_id', row.id)
      .order('display_order', { ascending: true }),
    supabase
      .from('listing_buttons')
      .select('id, type, value, label_override, position')
      .eq('listing_id', row.id)
      .order('position', { ascending: true })
      .order('created_at', { ascending: true }),
    supabase
      .from('media_attachments')
      .select('id, file_path, file_type, alt_text, display_order, is_approved')
      .eq('entity_id', row.id)
      .eq('entity_type', 'listing')
      .order('display_order', { ascending: true }),
    supabase
      .from('services')
      .select('id, name, description, price_display, is_featured, display_order')
      .eq('listing_id', row.id)
      .order('display_order', { ascending: true }),
    supabase.from('services').select('id, group_label').eq('listing_id', row.id),
    // Its own read so a database without the level columns still loads the page.
    supabase
      .from('listings')
      .select(
        'primary_level, extra_levels, categories!listings_category_id_fkey(default_level, allowed_levels)'
      )
      .eq('id', row.id)
      .maybeSingle(),
    // '*' so a database without open_to_partnerships (ticket 131),
    // peak_tier (ticket 105) or collective_name_opt_in (ticket 183) still loads.
    supabase.from('listings').select('*').eq('id', row.id).maybeSingle(),
    // Its own read so a database without the album column (ticket 193) still loads.
    (supabase as unknown as SupabaseClient)
      .from('media_attachments')
      .select('id, album')
      .eq('entity_id', row.id)
      .eq('entity_type', 'listing')
      .not('album', 'is', null),
  ])

  // One-to-one embeds come back as an object; guard the array shape too.
  const one = <T>(v: unknown): T | null =>
    (Array.isArray(v) ? (v[0] ?? null) : (v ?? null)) as T | null

  const details = one<FinishDetails>(row.listing_details_business)
  const pin = one<{ lat: unknown; lng: unknown }>(row.listing_details_business)
  const category = one<{ name: string; parent_id: string | null; is_active: boolean | null }>(row.categories)
  const city = one<{ slug: string; name: string; states: unknown }>(row.cities)
  const cityState = one<{ code: string }>(city?.states)

  const typedCity = city ? `${city.name}${cityState?.code ? `, ${cityState.code}` : ''}` : null
  const textCity = details?.city_text
    ? `${details.city_text}${details.state ? `, ${details.state}` : ''}`
    : null

  const groupById = new Map(
    ((groupRows as { id: string; group_label: string | null }[] | null) ?? []).map((g) => [
      g.id,
      g.group_label,
    ])
  )
  const services = ((serviceRows as FinishService[] | null) ?? []).map((s) => ({
    ...s,
    group_label: groupById.get(s.id) ?? null,
  }))

  const ownership = row.ownership_label as OwnershipLabel | null

  // Cuisine is for Food & Dining pages only (ticket 316).
  const attributeGroups = listingGroups(typeGroups, {
    topCategorySlug: topCategorySlug(categoryNodes, { id: row.category_id }),
    entityType: row.entity_type,
  })

  const levelData = levelError ? null : (levelRow as {
    primary_level?: string | null
    extra_levels?: string[] | null
    categories?: unknown
  } | null)
  const categoryLevels = levelsForCategory(
    one<{ default_level: string | null; allowed_levels: string[] | null }>(levelData?.categories)
  )
  const levels = levelData
    ? {
        primary: isBusinessLevel(levelData.primary_level)
          ? levelData.primary_level
          : categoryLevels.default_level,
        extras: (levelData.extra_levels ?? []).filter(isBusinessLevel),
        allowed: categoryLevels.allowed_levels,
      }
    : null

  return {
    id: row.id,
    name: row.name,
    status: row.status,
    trustTier: row.trust_tier,
    entityType: row.entity_type,
    tier: row.tier ?? null,
    socialsShowOnPage: socialLinksShowOnPage(row.source ?? null, row.tier ?? null, row.entity_type),
    tagline: row.tagline ?? null,
    metaTitle: row.meta_title ?? null,
    metaDescription: row.meta_description ?? null,
    coverImagePath: row.cover_image_path ?? null,
    coverUrl: resolveMediaPath(row.cover_image_path),
    logoPath: row.logo_path ?? null,
    logoUrl: resolveMediaPath(row.logo_path),
    // Same rule as the public page: only an ally page carries a label.
    ownershipLabel: ownership === 'ally' ? ownershipLabelText('ally', row.entity_type) : null,
    categoryName: category?.name ?? null,
    categoryId: row.category_id ?? null,
    // A retired category may not come back through the join at all.
    categoryNeedsMove: row.category_id
      ? !category || category.parent_id === null || category.is_active === false
      : false,
    locationLabel: typedCity ?? textCity,
    locationType: row.location_type ?? null,
    serviceArea: row.service_area_description?.trim() || null,
    onMap: !!details?.address_line_1?.trim() && pin?.lat != null && pin?.lng != null,
    publicUrl: buildEntityUrl(row.entity_type, city?.slug, row.slug),
    citySlug: city?.slug ?? null,
    near: toCreativeNear(pin?.lat, pin?.lng),
    details,
    media: (mediaRows as FinishMedia[] | null) ?? [],
    albums: albumError ? null : toAlbumMap(albumRows),
    services,
    hoursCount: countOpenDays(details?.hours ?? null),
    attributeGroups,
    selectedValueIds: ((attrRows as { value_id: string }[] | null) ?? []).map((r) => r.value_id),
    videos: (videoRows as FinishVideo[] | null) ?? [],
    peakTier: (partnerRow as { peak_tier?: string | null } | null)?.peak_tier ?? null,
    links:
      (linkRows as { id: string; link_type: string; url: string; label: string | null }[] | null) ??
      [],
    faqs: (faqRows as { id: string; question: string; answer: string }[] | null) ?? [],
    buttons: toExtraButtons(buttonRows),
    levels,
    openToPartnerships:
      (partnerRow as { open_to_partnerships?: boolean } | null)?.open_to_partnerships === true,
    collectiveNameOptIn:
      (partnerRow as { collective_name_opt_in?: boolean } | null)?.collective_name_opt_in === true,
  }
}
