import 'server-only'

import type { ReactElement } from 'react'

import { sendEmail } from '@/lib/email/resend'
import { NewPostEmail, newPostSubject } from '@/lib/email/templates/habit-alerts'
import { isFeatureEnabled } from '@/lib/env'
import { shownPosts, toOwnerPosts, type OwnerPost } from '@/lib/listings/happeningNow'
import { buildEntityUrl } from '@/lib/listings/url'
import { isWaking, localClock } from '@/lib/notify/clock'
import { habitFooter, habitLink, postalAddress } from '@/lib/notify/footer'
import { PREF_FOR_KIND, type SendKind } from '@/lib/notify/kinds'
import { claimSend, type ClaimResult } from '@/lib/notify/send'
import { listUnsubscribeHeaders, unsubscribeReady } from '@/lib/notify/token'
import type { createServiceClient } from '@/lib/supabase/server'

// =============================================================================
// Ticket 365: the hourly notify cron (habit plan B4). Ticket 378 brought the
// non-Shop sender to main:
//
//   * new_post: a live post, started in the last day, from a business the
//     member saved. Only with Happening Now on.
//
// The Shop's reorder, back-in-stock and list-match senders stay on
// staging/shop and come back with the Shop.
//
// Alerts are capped: 8:00 to 20:59 local, at most one a run per member, and
// claimSend holds the 2-a-week cap. Every send is claimed first, so a run that
// repeats can't send twice. Nothing reaches anyone with FEATURE_HABITS off,
// without EMAIL_PREFS_SECRET, without SENDER_POSTAL_ADDRESS, or without the
// member's own switch on.
// =============================================================================

type Service = ReturnType<typeof createServiceClient>

/** Bounds one run; the rest go next hour. */
export const MAX_RECIPIENTS = 2000
export const MAX_SENDS_PER_RUN = 300
/** How long a post stays worth an email. */
export const FRESH_MS = 24 * 60 * 60 * 1000
const CHUNK = 200

export interface NotifyDeps {
  send?: typeof sendEmail
  emailOf?: (service: Service, userId: string) => Promise<string | null>
}

export interface NotifySummary {
  skipped?: 'flag_off' | 'no_link' | 'no_postal'
  recipients: number
  sent: Partial<Record<SendKind, number>>
  held: Partial<Record<ClaimResult, number>>
  noEmail: number
  failed: number
}

interface PrefRow {
  user_id: string
  timezone: string | null
  list_alerts: boolean
}

interface PostRow extends OwnerPost {
  listing_id: string
  listings: {
    name: string
    slug: string
    entity_type: string
    tier: string | null
    cities: { slug: string } | null
  } | null
}

export interface FreshPost {
  id: string
  listingId: string
  businessName: string
  headline: string
  body: string | null
  href: string
}

async function defaultEmailOf(service: Service, userId: string): Promise<string | null> {
  const { data } = await service.auth.admin.getUserById(userId)
  return data?.user?.email ?? null
}

function chunks<T>(list: readonly T[]): T[][] {
  const out: T[][] = []
  for (let i = 0; i < list.length; i += CHUNK) out.push(list.slice(i, i + CHUNK))
  return out
}

/** Live posts started in the last day, as the page shows them under its plan's cap. */
export function freshPosts(rows: readonly PostRow[], now: Date): FreshPost[] {
  const byListing = new Map<string, PostRow[]>()
  for (const row of rows) {
    if (!row.listings) continue
    byListing.set(row.listing_id, [...(byListing.get(row.listing_id) ?? []), row])
  }
  const out: FreshPost[] = []
  for (const list of byListing.values()) {
    const listing = list[0]!.listings!
    for (const post of shownPosts(toOwnerPosts(list), listing.tier, now).shown) {
      if (now.getTime() - Date.parse(post.starts_at) > FRESH_MS) continue
      out.push({
        id: post.id,
        listingId: list[0]!.listing_id,
        businessName: listing.name,
        headline: post.headline,
        body: post.body,
        href: buildEntityUrl(listing.entity_type, listing.cities?.slug, listing.slug),
      })
    }
  }
  return out
}

// ─── Reads ───────────────────────────────────────────────────────────────────

async function loadFreshPosts(service: Service, userIds: string[], now: Date): Promise<Map<string, FreshPost[]>> {
  const byUser = new Map<string, FreshPost[]>()
  if (userIds.length === 0 || !isFeatureEnabled('happeningNow')) return byUser
  const nowIso = now.toISOString()
  const { data: recent, error } = await service
    .from('listing_posts')
    .select('listing_id')
    .eq('status', 'active')
    .gte('starts_at', new Date(now.getTime() - FRESH_MS).toISOString())
    .lte('starts_at', nowIso)
    .gt('ends_at', nowIso)
    .limit(500)
  if (error) throw new Error(`listing_posts read failed: ${error.message}`)
  const listingIds = [...new Set(((recent ?? []) as { listing_id: string }[]).map((r) => r.listing_id))]
  if (listingIds.length === 0) return byUser

  // Every live post on those pages: the plan's cap counts the older ones too.
  const { data: rows, error: rowsError } = await service
    .from('listing_posts')
    .select(
      `id, listing_id, headline, body, image_path, button_label, button_url, starts_at, ends_at, status, created_at,
       listings!inner(name, slug, entity_type, tier, status, deleted_at, cities!listings_city_id_fkey(slug))`
    )
    .in('listing_id', listingIds)
    .eq('status', 'active')
    .lte('starts_at', nowIso)
    .gt('ends_at', nowIso)
    .eq('listings.status', 'published')
    .is('listings.deleted_at', null)
    .not('listings.entity_type', 'in', '(job,event)')
  if (rowsError) throw new Error(`listing_posts read failed: ${rowsError.message}`)
  const posts = freshPosts((rows ?? []) as unknown as PostRow[], now)
  if (posts.length === 0) return byUser

  const byListing = new Map<string, FreshPost[]>()
  for (const p of posts) byListing.set(p.listingId, [...(byListing.get(p.listingId) ?? []), p])
  for (const ids of chunks(userIds)) {
    const { data: saves, error: savesError } = await service
      .from('saves')
      .select('user_id, listing_id')
      .in('listing_id', [...byListing.keys()])
      .in('user_id', ids)
    if (savesError) throw new Error(`saves read failed: ${savesError.message}`)
    for (const s of (saves ?? []) as { user_id: string; listing_id: string }[]) {
      byUser.set(s.user_id, [...(byUser.get(s.user_id) ?? []), ...(byListing.get(s.listing_id) ?? [])])
    }
  }
  return byUser
}

// ─── The run ─────────────────────────────────────────────────────────────────

interface Candidate {
  kind: SendKind
  ref: string
  subject: string
  email: (footer: NonNullable<ReturnType<typeof habitFooter>>) => ReactElement
}

export async function runNotifyJob(service: Service, now: Date = new Date(), deps: NotifyDeps = {}): Promise<NotifySummary> {
  const summary: NotifySummary = { recipients: 0, sent: {}, held: {}, noEmail: 0, failed: 0 }
  if (!isFeatureEnabled('habits')) return { ...summary, skipped: 'flag_off' }
  if (!unsubscribeReady()) return { ...summary, skipped: 'no_link' }
  if (!postalAddress()) return { ...summary, skipped: 'no_postal' }

  const send = deps.send ?? sendEmail
  const emailOf = deps.emailOf ?? defaultEmailOf

  const { data: prefData, error: prefError } = await service
    .from('notification_prefs')
    .select('user_id, timezone, list_alerts')
    .eq('list_alerts', true)
    .limit(MAX_RECIPIENTS)
  if (prefError) throw new Error(`notification_prefs read failed: ${prefError.message}`)
  const prefs = (prefData ?? []) as PrefRow[]
  summary.recipients = prefs.length
  if (prefs.length === 0) return summary

  const postsByUser = await loadFreshPosts(
    service,
    prefs.map((p) => p.user_id),
    now
  )

  let sends = 0
  for (const pref of prefs) {
    if (sends >= MAX_SENDS_PER_RUN) break
    if (!isWaking(localClock(now, pref.timezone))) continue
    const capped = postCandidates(postsByUser.get(pref.user_id) ?? [])
    if (capped.length === 0) continue

    let address: string | null | undefined
    const deliver = async (c: Candidate): Promise<boolean> => {
      const footer = habitFooter(pref.user_id, PREF_FOR_KIND[c.kind])
      if (!footer) return false
      address ??= await emailOf(service, pref.user_id).catch(() => null)
      if (!address) {
        summary.noEmail++
        return false
      }
      const claim = await claimSend(service, { userId: pref.user_id, kind: c.kind, ref: c.ref, now })
      if (claim !== 'claimed') {
        summary.held[claim] = (summary.held[claim] ?? 0) + 1
        return false
      }
      await send({
        to: address,
        subject: c.subject,
        react: c.email(footer),
        headers: listUnsubscribeHeaders(pref.user_id, PREF_FOR_KIND[c.kind]),
      })
      sends++
      summary.sent[c.kind] = (summary.sent[c.kind] ?? 0) + 1
      return true
    }

    // One capped alert a run: the first that goes out ends the member's turn.
    for (const c of capped) if (await deliver(c)) break
  }
  return summary
}

// ─── Candidates ──────────────────────────────────────────────────────────────

function postCandidates(posts: FreshPost[]): Candidate[] {
  return posts.map((p) => ({
    kind: 'new_post' as const,
    ref: `post:${p.id}`,
    subject: newPostSubject(p.businessName),
    email: (footer) => (
      <NewPostEmail
        businessName={p.businessName}
        headline={p.headline}
        postBody={p.body}
        buttonUrl={habitLink(p.href, 'new_post')}
        footer={footer}
      />
    ),
  }))
}
