import 'server-only'

import type { ReactElement } from 'react'

import { loadShopCatalog } from '@/lib/ai/cue/shopData'
import type { CatalogItem } from '@/lib/ai/cue/shopList'
import { sendEmail } from '@/lib/email/resend'
import {
  BackInStockEmail,
  NewMatchEmail,
  NewPostEmail,
  ReorderEmail,
  backInStockSubject,
  newMatchSubject,
  newPostSubject,
  reorderSubject,
} from '@/lib/email/templates/habit-alerts'
import { isFeatureEnabled } from '@/lib/env'
import { shownPosts, toOwnerPosts, type OwnerPost } from '@/lib/listings/happeningNow'
import { buildEntityUrl } from '@/lib/listings/url'
import { isNotAvailable, snapshotOf } from '@/lib/marketplace/savedLists/since'
import { itemKey, readItems, readSnapshot, type ListSnapshot, type SavedListItem } from '@/lib/marketplace/savedLists/shared'
import { productHref } from '@/lib/marketplace/shopItem'
import { isReorderHour, isWaking, localClock, type LocalClock } from '@/lib/notify/clock'
import { habitFooter, habitLink, postalAddress } from '@/lib/notify/footer'
import { PREF_FOR_KIND, type SendKind } from '@/lib/notify/kinds'
import { claimSend, type ClaimResult } from '@/lib/notify/send'
import { listUnsubscribeHeaders, unsubscribeReady } from '@/lib/notify/token'
import type { createServiceClient } from '@/lib/supabase/server'
import type { Json } from '@/lib/supabase/types'

// =============================================================================
// Ticket 365: the hourly notify cron (habit plan B4). Four senders:
//
//   * reorder: a list with Remind Me on, on its repeat day, 7:00 to 9:59
//     local. Not capped: the member picked the day.
//   * back_in_stock: an open stock_events row for a seller item a member
//     picked on a list, and the item can be bought now.
//   * new_match: a list matches items it didn't at the last visit or the last
//     alert. Then alert_snapshot moves on, so an item is never emailed twice.
//   * new_post: a live post, started in the last day, from a business the
//     member saved. Only with Happening Now on.
//
// The last three are capped alerts: 8:00 to 20:59 local, at most one a run
// per member (in that order), and claimSend holds the 2-a-week cap. Every send
// is claimed first, so a run that repeats can't send twice. Nothing reaches
// anyone with FEATURE_HABITS off, without EMAIL_PREFS_SECRET, without
// SENDER_POSTAL_ADDRESS, or without the member's own switch on.
// =============================================================================

type Service = ReturnType<typeof createServiceClient>

/** Bounds one run; the rest go next hour. */
export const MAX_RECIPIENTS = 2000
export const MAX_SENDS_PER_RUN = 300
/** How long a restock or a post stays worth an email. */
export const FRESH_MS = 24 * 60 * 60 * 1000
const CHUNK = 200
const NAMES_SHOWN = 3

export interface NotifyDeps {
  send?: typeof sendEmail
  loadCatalog?: (service: Service) => Promise<CatalogItem[]>
  emailOf?: (service: Service, userId: string) => Promise<string | null>
}

export interface NotifySummary {
  skipped?: 'flag_off' | 'no_link' | 'no_postal'
  recipients: number
  sent: Partial<Record<SendKind, number>>
  held: Partial<Record<ClaimResult, number>>
  noEmail: number
  eventsClosed: number
  failed: number
}

interface PrefRow {
  user_id: string
  timezone: string | null
  list_alerts: boolean
  back_in_stock: boolean
  reorder: boolean
}

interface ListRow {
  id: string
  profile_id: string
  name: string
  items: Json
  repeat_day: number | null
  remind: boolean
  last_snapshot: Json | null
  seen_snapshot: Json | null
  alert_snapshot: Json | null
}

interface StockEvent {
  id: string
  product_id: string
  created_at: string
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

const LIST_COLS =
  'id, profile_id, name, items, repeat_day, remind, last_snapshot, seen_snapshot, alert_snapshot'

async function defaultEmailOf(service: Service, userId: string): Promise<string | null> {
  const { data } = await service.auth.admin.getUserById(userId)
  return data?.user?.email ?? null
}

function chunks<T>(list: readonly T[]): T[][] {
  const out: T[][] = []
  for (let i = 0; i < list.length; i += CHUNK) out.push(list.slice(i, i + CHUNK))
  return out
}

// ─── Pure parts ──────────────────────────────────────────────────────────────

/**
 * The items a list matches now that no visit, shop or earlier alert has shown
 * the member. Stores are left out: the email names items.
 */
export function newMatchKeys(row: Pick<ListRow, 'last_snapshot' | 'seen_snapshot' | 'alert_snapshot'>, current: ListSnapshot): string[] {
  const base = readSnapshot(row.seen_snapshot) ?? readSnapshot(row.last_snapshot)
  if (!base) return []
  const known = new Set([...base.items, ...(readSnapshot(row.alert_snapshot)?.items ?? [])])
  return current.items.filter((k) => !known.has(k))
}

/** What the member has been told about now: never shrinks, so a returning item isn't new again. */
export function nextAlertSnapshot(row: Pick<ListRow, 'alert_snapshot'>, current: ListSnapshot): ListSnapshot {
  const before = readSnapshot(row.alert_snapshot)?.items ?? []
  return { v: 1, items: [...new Set([...before, ...current.items])].sort(), stores: current.stores }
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

async function loadLists(service: Service, userIds: string[]): Promise<Map<string, ListRow[]>> {
  const byUser = new Map<string, ListRow[]>()
  for (const ids of chunks(userIds)) {
    const { data, error } = await service.from('shopping_lists').select(LIST_COLS).in('profile_id', ids)
    if (error) throw new Error(`shopping_lists read failed: ${error.message}`)
    for (const row of (data ?? []) as ListRow[]) byUser.set(row.profile_id, [...(byUser.get(row.profile_id) ?? []), row])
  }
  return byUser
}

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
  /** After a send: what to write so it isn't sent again. */
  after?: () => Promise<void>
}

export async function runNotifyJob(service: Service, now: Date = new Date(), deps: NotifyDeps = {}): Promise<NotifySummary> {
  const summary: NotifySummary = { recipients: 0, sent: {}, held: {}, noEmail: 0, eventsClosed: 0, failed: 0 }
  if (!isFeatureEnabled('habits')) return { ...summary, skipped: 'flag_off' }
  if (!unsubscribeReady()) return { ...summary, skipped: 'no_link' }
  if (!postalAddress()) return { ...summary, skipped: 'no_postal' }

  const send = deps.send ?? sendEmail
  const emailOf = deps.emailOf ?? defaultEmailOf

  const { data: prefData, error: prefError } = await service
    .from('notification_prefs')
    .select('user_id, timezone, list_alerts, back_in_stock, reorder')
    .or('list_alerts.eq.true,back_in_stock.eq.true,reorder.eq.true')
    .limit(MAX_RECIPIENTS)
  if (prefError) throw new Error(`notification_prefs read failed: ${prefError.message}`)
  const prefs = (prefData ?? []) as PrefRow[]
  summary.recipients = prefs.length

  // Stock events close once they're a day old, whoever they reached.
  const staleBefore = new Date(now.getTime() - FRESH_MS).toISOString()
  const { data: closed, error: closeError } = await service
    .from('stock_events')
    .update({ processed_at: now.toISOString() })
    .is('processed_at', null)
    .lt('created_at', staleBefore)
    .select('id')
  if (closeError) summary.failed++
  else summary.eventsClosed = ((closed ?? []) as unknown[]).length
  if (prefs.length === 0) return summary

  const listUsers = prefs.filter((p) => p.list_alerts || p.back_in_stock || p.reorder).map((p) => p.user_id)
  const [lists, catalog, postsByUser, eventsRead] = await Promise.all([
    loadLists(service, listUsers),
    (deps.loadCatalog ?? loadShopCatalog)(service).catch(() => null),
    loadFreshPosts(
      service,
      prefs.filter((p) => p.list_alerts).map((p) => p.user_id),
      now
    ),
    service.from('stock_events').select('id, product_id, created_at').is('processed_at', null).order('created_at').limit(500),
  ])
  if (eventsRead.error) summary.failed++
  const events = (eventsRead.data ?? []) as StockEvent[]
  const index = new Map((catalog ?? []).map((c) => [itemKey(c.product.kind, c.product.id), c]))

  let sends = 0
  for (const pref of prefs) {
    if (sends >= MAX_SENDS_PER_RUN) break
    const clock = localClock(now, pref.timezone)
    const userLists = (lists.get(pref.user_id) ?? []).map((row) => ({ row, items: readItems(row.items) }))

    const uncapped: Candidate[] = pref.reorder && isReorderHour(clock) ? reorderCandidates(userLists, clock) : []
    const capped: Candidate[] = []
    if (isWaking(clock)) {
      if (pref.back_in_stock && catalog) capped.push(...stockCandidates(userLists, events, index))
      if (pref.list_alerts && catalog) capped.push(...matchCandidates(service, userLists, catalog, index, clock))
      if (pref.list_alerts) capped.push(...postCandidates(postsByUser.get(pref.user_id) ?? []))
    }
    if (uncapped.length === 0 && capped.length === 0) continue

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
      await c.after?.().catch(() => {
        summary.failed++
      })
      return true
    }

    for (const c of uncapped) await deliver(c)
    // One capped alert a run: the first that goes out ends the member's turn.
    for (const c of capped) if (await deliver(c)) break
  }
  return summary
}

// ─── Candidates ──────────────────────────────────────────────────────────────

type UserList = { row: ListRow; items: SavedListItem[] }

function reorderCandidates(lists: UserList[], clock: LocalClock): Candidate[] {
  return lists
    .filter(({ row, items }) => row.remind && row.repeat_day === clock.weekday && items.length > 0)
    .map(({ row, items }) => ({
      kind: 'reorder' as const,
      ref: `reorder:${row.id}:${clock.date}`,
      subject: reorderSubject(row.name),
      email: (footer) => (
        <ReorderEmail
          listName={row.name}
          day={clock.weekday}
          lines={items.length}
          buttonUrl={habitLink('/account/lists', 'reorder')}
          footer={footer}
        />
      ),
    }))
}

function stockCandidates(lists: UserList[], events: StockEvent[], index: Map<string, CatalogItem>): Candidate[] {
  const out: Candidate[] = []
  for (const event of events) {
    const found = index.get(itemKey('seller', event.product_id))
    if (!found) continue
    const list = lists.find(({ items }) =>
      items.some((i) => i.chosen_kind === 'seller' && i.chosen_id === event.product_id && !isNotAvailable(i, index))
    )
    if (!list) continue
    out.push({
      kind: 'back_in_stock',
      ref: `stock:${event.id}`,
      subject: backInStockSubject(found.product.name),
      email: (footer) => (
        <BackInStockEmail
          productName={found.product.name}
          shopName={found.product.shop?.name ?? null}
          listName={list.row.name}
          buttonUrl={habitLink(productHref(found.product.slug), 'back_in_stock')}
          footer={footer}
        />
      ),
    })
  }
  return out
}

function matchCandidates(
  service: Service,
  lists: UserList[],
  catalog: CatalogItem[],
  index: Map<string, CatalogItem>,
  clock: LocalClock
): Candidate[] {
  const out: Candidate[] = []
  for (const { row, items } of lists) {
    if (items.length === 0) continue
    const current = snapshotOf(items, catalog)
    const fresh = newMatchKeys(row, current)
    if (fresh.length === 0) continue
    const names = fresh.flatMap((k) => (index.get(k) ? [index.get(k)!.product.name] : [])).slice(0, NAMES_SHOWN)
    out.push({
      kind: 'new_match',
      ref: `list:${row.id}:${clock.date}`,
      subject: newMatchSubject(row.name),
      email: (footer) => (
        <NewMatchEmail
          listName={row.name}
          newNames={names}
          total={fresh.length}
          buttonUrl={habitLink('/account/lists', 'new_match')}
          footer={footer}
        />
      ),
      after: async () => {
        const { error } = await service
          .from('shopping_lists')
          .update({ alert_snapshot: nextAlertSnapshot(row, current) as unknown as Json })
          .eq('id', row.id)
        if (error) throw new Error(error.message)
      },
    })
  }
  return out
}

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
