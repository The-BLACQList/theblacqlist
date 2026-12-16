import 'server-only'

import { loadShopCatalog } from '@/lib/ai/cue/shopData'
import type { CatalogItem } from '@/lib/ai/cue/shopList'
import { pagePeriodCounts } from '@/lib/analytics/pageCounts'
import { needsYouItems, pageChecklist } from '@/lib/dashboard/home'
import { countReviewsToAnswer } from '@/lib/dashboard/homeData'
import { oneThingToday } from '@/lib/dashboard/oneThing'
import { sendEmail } from '@/lib/email/resend'
import {
  MIN_EDIT_SECTIONS,
  OwnerWeeklyEmail,
  WEEKLY_EDIT_SUBJECT,
  WeeklyEditEmail,
  editSectionCount,
  ownerWeeklySubject,
  type OwnerWeeklyData,
  type WeeklyEditData,
} from '@/lib/email/templates/habit-weekly'
import { isFeatureEnabled } from '@/lib/env'
import { lastFullWeekStart } from '@/lib/featured/buckets'
import { buildEntityUrl } from '@/lib/listings/url'
import { easternDate } from '@/lib/marketplace/orders/businessDays'
import { newSinceSeen } from '@/lib/marketplace/savedLists/server'
import { sellingOpen } from '@/lib/marketplace/sellerAccess'
import { canSellFrom } from '@/lib/marketplace/sellerSetup'
import { PAID_ORDER_STATUSES } from '@/lib/marketplace/sellerShopHome'
import { shopWeek, type ShopWeekProduct } from '@/lib/notify/ownerShopWeek'
import { readItems } from '@/lib/marketplace/savedLists/shared'
import { localClock, type LocalClock } from '@/lib/notify/clock'
import { habitFooter, habitLink, postalAddress } from '@/lib/notify/footer'
import { PREF_FOR_KIND, type SendKind } from '@/lib/notify/kinds'
import { MAX_RECIPIENTS } from '@/lib/notify/notifyJob'
import { claimSend, type ClaimResult } from '@/lib/notify/send'
import { cleanTimezone, FALLBACK_TIMEZONE } from '@/lib/notify/timezone'
import { listUnsubscribeHeaders, unsubscribeReady } from '@/lib/notify/token'
import { communityTotals } from '@/lib/spend/aggregate-privacy'
import { readCountedSpend } from '@/lib/spend/counted-spend'
import { buildTotals, formatDollars, type PersonalReceipt } from '@/lib/spend/personal-spend'
import { activePostLimit, canAccess } from '@/lib/stripe/features'
import type { createServiceClient } from '@/lib/supabase/server'
import type { Json } from '@/lib/supabase/types'

// =============================================================================
// Ticket 368: the Thursday emails (habit plan B5), from the hourly notify cron.
//
//   * weekly_edit: Thursday 8:00 to 8:59 local. New on saved lists, events this
//     weekend near the home city, one earned Featured business, the member's
//     footprint, and on the first Thursday of a month last month's Collective
//     totals, held under 5 receipts. Skipped with fewer than 2 sections.
//   * owner_weekly: the same hour. The newest page's last 7 days when the plan
//     has numbers, what Needs You shows, and One Thing Today.
//
// Neither counts toward the 2-a-week alert cap. The ref is the member's local
// Thursday, so a repeated run can't send twice. Nothing goes out with
// FEATURE_HABITS off, without the unsubscribe secret or the postal address,
// or without the member's own switch on.
// =============================================================================

type Service = ReturnType<typeof createServiceClient>

export const EDIT_WEEKDAY = 4
export const EDIT_HOUR = 8
export const isEditHour = (c: LocalClock) => c.weekday === EDIT_WEEKDAY && c.hour === EDIT_HOUR
export const isFirstThursday = (c: LocalClock) => Number(c.date.slice(8, 10)) <= 7

/** "This weekend" from a Thursday morning: the next four days. */
export const WEEKEND_MS = 4 * 24 * 60 * 60 * 1000
const WEEK_MS = 7 * 24 * 60 * 60 * 1000
const SHOWN = 3
const CHUNK = 200

export interface WeeklyDeps {
  send?: typeof sendEmail
  loadCatalog?: (service: Service) => Promise<CatalogItem[]>
  emailOf?: (service: Service, userId: string) => Promise<string | null>
}

export interface WeeklySummary {
  skipped?: 'flag_off' | 'no_link' | 'no_postal'
  due: number
  sent: Partial<Record<SendKind, number>>
  held: Partial<Record<ClaimResult, number>>
  thin: number
  noPage: number
  noEmail: number
  failed: number
}

interface PrefRow {
  user_id: string
  timezone: string | null
  weekly_edit: boolean
  owner_weekly: boolean
}

// ─── Pure parts ──────────────────────────────────────────────────────────────

/** Last month, from the member's local date: its bounds and its name. */
export function previousMonth(localDate: string): { from: string; until: string; label: string } {
  const [y, m] = localDate.split('-').map(Number) as [number, number]
  const py = m === 1 ? y - 1 : y
  const pm = m === 1 ? 12 : m - 1
  const pad = (n: number) => String(n).padStart(2, '0')
  const label = new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'UTC' }).format(
    new Date(Date.UTC(py, pm - 1, 1))
  )
  return { from: `${py}-${pad(pm)}-01`, until: `${y}-${pad(m)}-01`, label }
}

/** "Sat, Jan 23, 7:00 PM" in the member's zone. */
export function eventWhen(startsAt: string, timezone: string | null): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: cleanTimezone(timezone) ?? FALLBACK_TIMEZONE,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(startsAt))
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

function group<T>(rows: readonly T[], key: (row: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>()
  for (const row of rows) out.set(key(row), [...(out.get(key(row)) ?? []), row])
  return out
}

// ─── Reads for the Edit ──────────────────────────────────────────────────────

interface EditReads {
  cityOf: Map<string, { id: string; name: string }>
  eventsByCity: Map<string, { name: string; startsAt: string; href: string }[]>
  featured: { name: string; href: string; cityId: string | null }[]
  receiptsByUser: Map<string, PersonalReceipt[]>
  listsByUser: Map<string, { name: string; row: unknown; items: Json }[]>
  catalog: CatalogItem[] | null
  collective: WeeklyEditData['collective'] | 'none'
}

interface EventRow {
  starts_at: string
  listings: {
    name: string
    slug: string
    entity_type: string
    city_id: string | null
    cities: { slug: string } | null
  } | null
}

interface AwardRow {
  score: number | null
  listings: {
    name: string
    slug: string
    entity_type: string
    city_id: string | null
    cities: { slug: string } | null
  } | null
}

async function loadEditReads(
  service: Service,
  users: PrefRow[],
  now: Date,
  deps: WeeklyDeps,
  summary: WeeklySummary
): Promise<EditReads> {
  const ids = users.map((u) => u.user_id)
  const fail = () => {
    summary.failed++
  }

  // Home city.
  const cityIdOf = new Map<string, string>()
  for (const part of chunks(ids)) {
    const { data, error } = await service.from('profiles').select('id, city_id').in('id', part)
    if (error) fail()
    for (const p of (data ?? []) as { id: string; city_id: string | null }[]) {
      if (p.city_id) cityIdOf.set(p.id, p.city_id)
    }
  }
  const cityIds = [...new Set(cityIdOf.values())]
  const cityName = new Map<string, string>()
  const eventsByCity = new Map<string, { name: string; startsAt: string; href: string }[]>()
  if (cityIds.length > 0) {
    const [{ data: cities, error: citiesError }, { data: events, error: eventsError }] = await Promise.all([
      service.from('cities').select('id, name').in('id', cityIds),
      service
        .from('listing_details_event')
        .select(
          'starts_at, listings!inner(name, slug, entity_type, city_id, status, deleted_at, cities!listings_city_id_fkey(slug))'
        )
        .gte('starts_at', now.toISOString())
        .lt('starts_at', new Date(now.getTime() + WEEKEND_MS).toISOString())
        .in('listings.city_id', cityIds)
        .eq('listings.status', 'published')
        .is('listings.deleted_at', null)
        .order('starts_at')
        .limit(300),
    ])
    if (citiesError) fail()
    if (eventsError) fail()
    for (const c of (cities ?? []) as { id: string; name: string }[]) cityName.set(c.id, c.name)
    for (const e of (events ?? []) as unknown as EventRow[]) {
      const l = e.listings
      if (!l?.city_id) continue
      const list = eventsByCity.get(l.city_id) ?? []
      if (list.length >= SHOWN) continue
      list.push({ name: l.name, startsAt: e.starts_at, href: buildEntityUrl(l.entity_type, l.cities?.slug, l.slug) })
      eventsByCity.set(l.city_id, list)
    }
  }
  const cityOf = new Map<string, { id: string; name: string }>()
  for (const [userId, cityId] of cityIdOf) {
    const name = cityName.get(cityId)
    if (name) cityOf.set(userId, { id: cityId, name })
  }

  // Last week's earned Featured, best score first.
  const { data: awards, error: awardsError } = await service
    .from('featured_awards')
    .select(
      'score, listings!inner(name, slug, entity_type, city_id, status, deleted_at, cities!listings_city_id_fkey(slug))'
    )
    .eq('week_start', lastFullWeekStart(now))
    .eq('listings.status', 'published')
    .is('listings.deleted_at', null)
  if (awardsError) fail()
  const featured = ((awards ?? []) as unknown as AwardRow[])
    .filter((a) => a.listings && a.listings.entity_type !== 'event' && a.listings.entity_type !== 'job')
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
    .map((a) => ({
      name: a.listings!.name,
      href: buildEntityUrl(a.listings!.entity_type, a.listings!.cities?.slug, a.listings!.slug),
      cityId: a.listings!.city_id,
    }))

  // Footprint: the member's own receipts. Only approved ones count as money.
  const receiptsByUser = new Map<string, PersonalReceipt[]>()
  for (const part of chunks(ids)) {
    const { data, error } = await service
      .from('receipt_uploads')
      .select('user_id, amount_cents, purchase_date, status, listing_id')
      .in('user_id', part)
    if (error) fail()
    for (const [userId, rows] of group((data ?? []) as (PersonalReceipt & { user_id: string })[], (r) => r.user_id)) {
      receiptsByUser.set(userId, rows)
    }
  }

  // Saved lists, matched against the Shop now.
  const listsByUser = new Map<string, { name: string; row: unknown; items: Json }[]>()
  for (const part of chunks(ids)) {
    const { data, error } = await service
      .from('shopping_lists')
      .select('profile_id, name, items, last_snapshot, seen_snapshot')
      .in('profile_id', part)
    if (error) fail()
    for (const row of (data ?? []) as { profile_id: string; name: string; items: Json }[]) {
      listsByUser.set(row.profile_id, [...(listsByUser.get(row.profile_id) ?? []), { name: row.name, row, items: row.items }])
    }
  }
  const catalog = listsByUser.size > 0 ? await (deps.loadCatalog ?? loadShopCatalog)(service).catch(() => null) : null

  // The Collective, last month, on a first Thursday. Under 5 receipts it holds.
  let collective: EditReads['collective'] = 'none'
  const first = users.find((u) => isFirstThursday(localClock(now, u.timezone)))
  if (first) {
    const month = previousMonth(localClock(now, first.timezone).date)
    // The shared public read (ticket 278): every row, past the 1,000-row cap,
    // with the same opt-out and listed-business rules as The Collective page.
    // Counted last month: the receipt's counted time, compared as dates.
    const { data, error } = await readCountedSpend(service)
    if (error) fail()
    const inMonth = data.filter((r) => r.created_at >= month.from && r.created_at < month.until)
    const totals = error ? null : communityTotals(inMonth)
    collective = totals
      ? {
          month: month.label,
          amount: formatDollars(totals.amountCents),
          receipts: totals.receipts,
          businesses: totals.businesses,
          url: habitLink('/flow-map', 'weekly_edit'),
        }
      : null
  }

  return { cityOf, eventsByCity, featured, receiptsByUser, listsByUser, catalog, collective }
}

/** One member's Edit from the reads. */
export function buildEdit(userId: string, pref: Pick<PrefRow, 'timezone'>, now: Date, reads: EditReads): WeeklyEditData {
  const city = reads.cityOf.get(userId) ?? null
  const clock = localClock(now, pref.timezone)

  const newSince: WeeklyEditData['newSince'] = []
  if (reads.catalog) {
    for (const list of reads.listsByUser.get(userId) ?? []) {
      const count = newSinceSeen(list.row as never, readItems(list.items), reads.catalog)
      if (count && count > 0) newSince.push({ listName: list.name, count })
    }
  }

  const business =
    (city ? reads.featured.find((f) => f.cityId === city.id) : undefined) ?? reads.featured[0] ?? null

  const totals = buildTotals(reads.receiptsByUser.get(userId) ?? [])

  return {
    newSince: newSince.slice(0, SHOWN),
    newSinceUrl: habitLink('/account/lists', 'weekly_edit'),
    weekend: (city ? (reads.eventsByCity.get(city.id) ?? []) : []).map((e) => ({
      name: e.name,
      when: eventWhen(e.startsAt, pref.timezone),
      href: habitLink(e.href, 'weekly_edit'),
    })),
    cityName: city?.name ?? null,
    business: business ? { name: business.name, href: habitLink(business.href, 'weekly_edit') } : null,
    footprint:
      totals.approvedReceiptCount > 0
        ? {
            amount: formatDollars(totals.approvedAmountCents),
            businesses: totals.businessCount,
            url: habitLink('/account/spending', 'weekly_edit'),
          }
        : null,
    collective: isFirstThursday(clock) && reads.collective !== 'none' ? reads.collective : null,
  }
}

// ─── The owner's note ────────────────────────────────────────────────────────

interface OwnerPage {
  id: string
  name: string
  slug: string
  status: string | null
  entity_type: string
  tier: string | null
  tagline: string | null
  meta_title: string | null
  cover_image_path: string | null
  cities: { slug: string } | null
  listing_details_business: {
    description: string | null
    phone: string | null
    website_url: string | null
    cta_type: string | null
  } | null
}

/** Messages from others since the owner last read each chat on this page. */
async function unreadForOwner(service: Service, ownerId: string, listingId: string): Promise<number> {
  const { data: convs, error } = await service
    .from('conversations')
    .select('id, owner_last_read_at')
    .eq('listing_id', listingId)
  if (error || !convs || convs.length === 0) return 0
  const readAt = new Map((convs as { id: string; owner_last_read_at: string | null }[]).map((c) => [c.id, c.owner_last_read_at]))
  const { data: msgs, error: msgError } = await service
    .from('messages')
    .select('conversation_id, created_at, sender_user_id')
    .in('conversation_id', [...readAt.keys()])
    .or(`sender_user_id.is.null,sender_user_id.neq.${ownerId}`)
    .order('created_at', { ascending: false })
    .limit(1000)
  if (msgError) return 0
  return ((msgs ?? []) as { conversation_id: string; created_at: string }[]).filter((m) => {
    const read = readAt.get(m.conversation_id)
    return !read || Date.parse(m.created_at) > Date.parse(read)
  }).length
}

export async function buildOwnerNote(service: Service, ownerId: string, now: Date): Promise<OwnerWeeklyData | null> {
  const { data, error } = await service
    .from('listings')
    .select(
      `id, name, slug, status, entity_type, tier, tagline, meta_title, cover_image_path,
       cities!listings_city_id_fkey(slug),
       listing_details_business(description, phone, website_url, cta_type)`
    )
    .eq('owner_user_id', ownerId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(1)
  if (error) throw new Error(`listings read failed: ${error.message}`)
  const page = ((data ?? []) as unknown as OwnerPage[])[0]
  if (!page) return null

  const details = page.listing_details_business
  const publicUrl = buildEntityUrl(page.entity_type, page.cities?.slug, page.slug)
  const limit = activePostLimit(page.tier)
  const canPost = isFeatureEnabled('happeningNow') && (limit === null || limit > 0)
  const nowIso = now.toISOString()

  const [counts, messagesUnread, receiptsToVerify, reviewsToAnswer, activePosts] = await Promise.all([
    canAccess(page.tier, 'analytics')
      ? pagePeriodCounts(service as never, page.id, new Date(now.getTime() - WEEK_MS).toISOString(), nowIso).catch(
          () => null
        )
      : Promise.resolve(null),
    isFeatureEnabled('messaging') ? unreadForOwner(service, ownerId, page.id) : Promise.resolve(undefined),
    isFeatureEnabled('ownerReceiptReview')
      ? service
          .from('receipt_uploads')
          .select('id', { count: 'exact', head: true })
          .eq('listing_id', page.id)
          .eq('status', 'pending_review')
          .neq('user_id', ownerId)
          .then(({ count, error: e }) => (e ? 0 : (count ?? 0)))
      : Promise.resolve(undefined),
    page.status === 'published' ? countReviewsToAnswer(service as never, page.id) : Promise.resolve(0),
    canPost
      ? service.from('listing_posts').select('id').eq('listing_id', page.id).eq('status', 'active').gt('ends_at', nowIso).limit(1)
      : Promise.resolve({ data: [], error: null }),
  ])

  const waiting = needsYouItems({
    pageId: page.id,
    messagesUnread,
    receiptsToVerify,
    reviewsToAnswer,
    publicUrl,
    status: page.status,
  }).map((n) => ({ label: n.label, detail: n.detail, href: habitLink(n.href, 'owner_weekly') }))

  const checklist = pageChecklist({
    cover: !!page.cover_image_path,
    tagline: !!page.tagline,
    description: !!details?.description,
    contact: !!details?.phone || !!details?.website_url,
    cta: !!details?.cta_type,
    seoTitle: !!page.meta_title,
  })
  // A failed read suggests nothing about posts rather than the wrong thing.
  const hasActivePost = activePosts.error ? true : (activePosts.data?.length ?? 0) > 0
  const one = oneThingToday({ pageId: page.id, checklist, canPost, hasActivePost, now })

  return {
    pageName: page.name,
    stats: counts ? { views: counts.views, saves: counts.saves } : null,
    waiting,
    oneThing: { label: one.label, detail: one.detail, href: habitLink(one.href, 'owner_weekly') },
    shop: await readShopWeek(service, page, now),
  }
}

/**
 * Shop round 2, 2c: the Your Shop part for a page that sells. The same reads
 * as Shop Home (app/dashboard/shop/page.tsx). A failed read leaves the part
 * out rather than saying the wrong thing.
 */
async function readShopWeek(service: Service, page: OwnerPage, now: Date) {
  if (!sellingOpen() || !canSellFrom(page)) return null
  const paid = [...PAID_ORDER_STATUSES]
  const weekAgo = new Date(now.getTime() - WEEK_MS).toISOString()
  const [products, toShip, sales] = await Promise.all([
    service
      .from('marketplace_products')
      .select('id, name, product_variants(stock_mode, quantity, low_stock_threshold, is_active)')
      .eq('listing_id', page.id)
      .eq('status', 'active'),
    service
      .from('seller_orders')
      .select('ship_by, revised_ship_by, orders!inner(status)')
      .eq('listing_id', page.id)
      .eq('fulfillment_status', 'to_ship')
      .in('orders.status', paid)
      .limit(500),
    service
      .from('seller_orders')
      .select('items_cents, shipping_cents, refunded_cents, tax_cents, orders!inner(status, paid_at)')
      .eq('listing_id', page.id)
      .in('orders.status', paid)
      .gte('orders.paid_at', weekAgo)
      .limit(1000),
  ])
  if (products.error || toShip.error || sales.error) return null
  type SaleRow = { items_cents: number; shipping_cents: number; refunded_cents: number; tax_cents: number; orders: { paid_at: string | null } }
  return shopWeek({
    products: (products.data ?? []) as unknown as ShopWeekProduct[],
    toShip: (toShip.data ?? []) as unknown as { ship_by: string | null; revised_ship_by: string | null }[],
    sales: ((sales.data ?? []) as unknown as SaleRow[]).map((r) => ({ ...r, paid_at: r.orders.paid_at })),
    now,
    today: easternDate(now),
    link: (path) => habitLink(path, 'owner_weekly'),
  })
}

// ─── The run ─────────────────────────────────────────────────────────────────

export async function runWeeklyJob(service: Service, now: Date = new Date(), deps: WeeklyDeps = {}): Promise<WeeklySummary> {
  const summary: WeeklySummary = { due: 0, sent: {}, held: {}, thin: 0, noPage: 0, noEmail: 0, failed: 0 }
  if (!isFeatureEnabled('habits')) return { ...summary, skipped: 'flag_off' }
  if (!unsubscribeReady()) return { ...summary, skipped: 'no_link' }
  if (!postalAddress()) return { ...summary, skipped: 'no_postal' }

  const send = deps.send ?? sendEmail
  const emailOf = deps.emailOf ?? defaultEmailOf

  const { data, error } = await service
    .from('notification_prefs')
    .select('user_id, timezone, weekly_edit, owner_weekly')
    .or('weekly_edit.eq.true,owner_weekly.eq.true')
    .limit(MAX_RECIPIENTS)
  if (error) throw new Error(`notification_prefs read failed: ${error.message}`)
  const due = ((data ?? []) as PrefRow[]).filter((p) => isEditHour(localClock(now, p.timezone)))
  summary.due = due.length
  if (due.length === 0) return summary

  const editUsers = due.filter((p) => p.weekly_edit)
  const reads = editUsers.length > 0 ? await loadEditReads(service, editUsers, now, deps, summary) : null

  for (const pref of due) {
    const clock = localClock(now, pref.timezone)
    let address: string | null | undefined
    const deliver = async (kind: SendKind, subject: string, email: (f: NonNullable<ReturnType<typeof habitFooter>>) => React.ReactElement) => {
      const footer = habitFooter(pref.user_id, PREF_FOR_KIND[kind])
      if (!footer) return
      address ??= await emailOf(service, pref.user_id).catch(() => null)
      if (!address) {
        summary.noEmail++
        return
      }
      const claim = await claimSend(service, { userId: pref.user_id, kind, ref: `${kind}:${clock.date}`, now })
      if (claim !== 'claimed') {
        summary.held[claim] = (summary.held[claim] ?? 0) + 1
        return
      }
      await send({
        to: address,
        subject,
        react: email(footer),
        headers: listUnsubscribeHeaders(pref.user_id, PREF_FOR_KIND[kind]),
      })
      summary.sent[kind] = (summary.sent[kind] ?? 0) + 1
    }

    try {
      if (pref.weekly_edit && reads) {
        const edit = buildEdit(pref.user_id, pref, now, reads)
        if (editSectionCount(edit) < MIN_EDIT_SECTIONS) summary.thin++
        else
          await deliver('weekly_edit', WEEKLY_EDIT_SUBJECT, (footer) => (
            <WeeklyEditEmail data={edit} buttonUrl={habitLink('/', 'weekly_edit')} footer={footer} />
          ))
      }
      if (pref.owner_weekly) {
        const note = await buildOwnerNote(service, pref.user_id, now)
        if (!note) summary.noPage++
        else
          await deliver('owner_weekly', ownerWeeklySubject(note.pageName), (footer) => (
            <OwnerWeeklyEmail data={note} buttonUrl={habitLink('/dashboard', 'owner_weekly')} footer={footer} />
          ))
      }
    } catch (err) {
      console.error('[cron/notify] weekly send failed:', err instanceof Error ? err.message : err)
      summary.failed++
    }
  }
  return summary
}
