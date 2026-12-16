// =============================================================================
// Posts from places a member saved, new since a moment. Pure.
//
// Shared by the new-post alert (lib/notify/notifyJob.tsx, "since a day ago")
// and Since You Last Came on My Account (ticket 382, "since your last visit"),
// so the page and the email agree on what counts as new. A post counts when
// it is live now, shows on the page under its plan's cap, and started after
// `since`.
// =============================================================================

import { shownPosts, toOwnerPosts, type OwnerPost } from '@/lib/listings/happeningNow'
import { buildEntityUrl } from '@/lib/listings/url'

export interface PostRow extends OwnerPost {
  listing_id: string
  listings: {
    name: string
    slug: string
    entity_type: string
    tier: string | null
    cities: { slug: string } | null
  } | null
}

/** The select for PostRow; filter listings to published, not deleted, not job or event. */
export const POST_ROW_COLS = `id, listing_id, headline, body, image_path, button_label, button_url, starts_at, ends_at, status, created_at,
       listings!inner(name, slug, entity_type, tier, status, deleted_at, cities!listings_city_id_fkey(slug))`

export interface FreshPost {
  id: string
  listingId: string
  businessName: string
  headline: string
  body: string | null
  href: string
  startsAt: string
}

/** Live posts that started after `since`, as each page shows them under its plan's cap. */
export function postsSince(rows: readonly PostRow[], since: Date, now: Date): FreshPost[] {
  const byListing = new Map<string, PostRow[]>()
  for (const row of rows) {
    if (!row.listings) continue
    byListing.set(row.listing_id, [...(byListing.get(row.listing_id) ?? []), row])
  }
  const out: FreshPost[] = []
  for (const list of byListing.values()) {
    const listing = list[0]!.listings!
    for (const post of shownPosts(toOwnerPosts(list), listing.tier, now).shown) {
      if (Date.parse(post.starts_at) < since.getTime()) continue
      out.push({
        id: post.id,
        listingId: list[0]!.listing_id,
        businessName: listing.name,
        headline: post.headline,
        body: post.body,
        href: buildEntityUrl(listing.entity_type, listing.cities?.slug, listing.slug),
        startsAt: post.starts_at,
      })
    }
  }
  return out
}
