import 'server-only'

import { loadShopCatalog } from '@/lib/ai/cue/shopData'
import type { CatalogItem } from '@/lib/ai/cue/shopList'
import { SINCE_KIND_LABEL, type SinceItem } from '@/lib/account/sinceLastCame'
import { loadSinceLastCame } from '@/lib/account/sinceLastCameData'
import { WEEK_CARD_LABEL, type WeekCard, type YourWeek } from '@/lib/account/yourWeek'
import { loadYourWeek, newWeekShare, type WeekShare } from '@/lib/account/yourWeekData'
import { pagePeriodCounts } from '@/lib/analytics/pageCounts'
import { descriptionDone, needsYouItems, pageChecklist } from '@/lib/dashboard/home'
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
  type EditItem,
  type OwnerWeeklyData,
  type WeeklyEditData,
} from '@/lib/email/templates/habit-weekly'
import { isFeatureEnabled } from '@/lib/env'
import { buildEntityUrl } from '@/lib/listings/url'
import { easternDate } from '@/lib/marketplace/orders/businessDays'
import { newSinceSeen } from '@/lib/marketplace/savedLists/server'
import { readItems } from '@/lib/marketplace/savedLists/shared'
import { sellingOpen } from '@/lib/marketplace/sellerAccess'
import { canSellFrom } from '@/lib/marketplace/sellerSetup'
import { PAID_ORDER_STATUSES } from '@/lib/marketplace/sellerShopHome'
import { localClock, type LocalClock } from '@/lib/notify/clock'
import { habitFooter, habitLink, postalAddress } from '@/lib/notify/footer'
import { PREF_FOR_KIND, type SendKind } from '@/lib/notify/kinds'
import { MAX_RECIPIENTS } from '@/lib/notify/notifyJob'
import { shopWeek, type ShopWeekProduct } from '@/lib/notify/ownerShopWeek'
import { claimSend, type ClaimResult } from '@/lib/notify/send'
import { listUnsubscribeHeaders, unsubscribeReady } from '@/lib/notify/token'
import { ALL_INTERESTS, INTERESTS_METADATA_KEY, readSavedInterests } from '@/lib/onboarding/interests'
import { activePostLimit, canAccess } from '@/lib/stripe/features'
import type { createServiceClient } from '@/lib/supabase/server'
import type { Json } from '@/lib/supabase/types'

// =============================================================================
// Tickets 368 and 384 (My Account H7): the Thursday emails (habit plan B5),
// from the hourly notify cron.
//
//   * weekly_edit: Thursday 8:00 to 8:59 local. This Week Near You from the
//     account page's own builder (loadYourWeek), so the page and the email
//     tell the same story, with One Business to Know in its own section, and
//     new posts, deals and events from places the member saved in the last 7
//     days (loadSinceLastCame with a fixed window: it neither reads nor moves
//     the page's visit window). Skipped with fewer than 2 sections.
//   * owner_weekly: the same hour. The newest page's last 7 days when the plan
//     has numbers, what Needs You shows, and One Thing Today.
//
// One run shares each city's reads across its members (WeekShare). Neither
// email counts toward the 2-a-week alert cap. The ref is the member's local
// Thursday, so a repeated run can't send twice. Nothing goes out with
// FEATURE_HABITS off, without the unsubscribe secret or the postal address,
// or without the member's own switch on.
//
// On staging/shop (H8) the Shop's list section (New Since You Last Looked)
// and the owner note's Your Shop part come back. Left off while The
// Collective is covered: the footprint and the monthly Collective recap.
// =============================================================================

type Service = ReturnType<typeof createServiceClient>
type WeekClient = Parameters<typeof loadYourWeek>[0]

export const EDIT_WEEKDAY = 4
export const EDIT_HOUR = 8
export const isEditHour = (c: LocalClock) => c.weekday === EDIT_WEEKDAY && c.hour === EDIT_HOUR

/** "New From Places You Saved" looks back a week: the Edit's own rhythm. */
export const SAVED_LOOKBACK_MS = 7 * 24 * 60 * 60 * 1000
const WEEK_MS = SAVED_LOOKBACK_MS
/** Saved lists shown under New Since You Last Looked. */
const LISTS_SHOWN = 3

export interface Member {
  email: string | null
  interests: string[]
}

export interface WeeklyDeps {
  send?: typeof sendEmail
  memberOf?: (service: Service, userId: string) => Promise<Member>
  loadWeek?: (
    service: Service,
    userId: string,
    opts: { interests: string[]; now: Date; share: WeekShare }
  ) => Promise<YourWeek>
  loadSaved?: (service: Service, userId: string, opts: { now: Date; from: Date }) => Promise<SinceItem[]>
  /** The Shop's catalog, read once per run, only when a member has a list. */
  loadCatalog?: (service: Service) => Promise<CatalogItem[]>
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

// ─── Defaults ────────────────────────────────────────────────────────────────

async function defaultMemberOf(service: Service, userId: string): Promise<Member> {
  const { data } = await service.auth.admin.getUserById(userId)
  const user = data?.user
  return {
    email: user?.email ?? null,
    interests: readSavedInterests(user?.user_metadata?.[INTERESTS_METADATA_KEY], ALL_INTERESTS.length).map((i) => i.slug),
  }
}

const defaultLoadWeek: NonNullable<WeeklyDeps['loadWeek']> = (service, userId, opts) =>
  loadYourWeek(service as unknown as WeekClient, userId, opts)

const defaultLoadSaved: NonNullable<WeeklyDeps['loadSaved']> = async (service, userId, opts) =>
  // No interests: this section is the member's saved places only.
  (await loadSinceLastCame(service as unknown as WeekClient, userId, { interests: [], ...opts })).items.filter(
    (i) => i.kind !== 'new'
  )

type NewSince = NonNullable<WeeklyEditData['newSince']>

/** Shop (368): the member's saved lists with new options since their last look. */
async function newOnLists(
  service: Service,
  userId: string,
  catalog: () => Promise<CatalogItem[] | null>
): Promise<NewSince> {
  const { data, error } = await service
    .from('shopping_lists')
    .select('profile_id, name, items, last_snapshot, seen_snapshot')
    .eq('profile_id', userId)
  // A failed read leaves the section out rather than costing the whole Edit.
  if (error) return []
  const lists = (data ?? []) as { name: string; items: Json }[]
  if (lists.length === 0) return []
  const items = await catalog()
  if (!items) return []
  const out: NewSince = []
  for (const list of lists) {
    const count = newSinceSeen(list as never, readItems(list.items), items)
    if (count && count > 0) out.push({ listName: list.name, count })
  }
  return out
}

// ─── The Edit, pure ──────────────────────────────────────────────────────────

const weekNote = (c: WeekCard) => [WEEK_CARD_LABEL[c.kind], c.byline].filter(Boolean).join(' · ')

/**
 * One member's Edit from the page's week and their saved places. The cards are
 * the page's cards, in the page's order; the pick gets its own section.
 */
export function buildEdit(
  week: YourWeek,
  saved: readonly SinceItem[],
  newSince: readonly NewSince[number][] = []
): WeeklyEditData {
  const link = (href: string) => habitLink(href, 'weekly_edit')
  const cards = [week.hero, ...week.more].filter((c): c is WeekCard => c !== null)
  const pick = cards.find((c) => c.kind === 'pick') ?? null
  const toItem = (c: WeekCard): EditItem => ({ title: c.title, note: weekNote(c) || null, href: link(c.href) })
  return {
    // Featured from anywhere is not "near" them, even with a city.
    cityName: week.city && week.rung !== 'featured' ? week.city.name : null,
    weekLabel: week.window.label,
    week: cards.filter((c) => c.kind !== 'pick').map(toItem),
    business: pick ? { title: pick.title, note: pick.categoryName, href: link(pick.href) } : null,
    saved: saved.map((i) => ({ title: i.title, note: `${SINCE_KIND_LABEL[i.kind]} · ${i.byline}`, href: link(i.href) })),
    newSince: newSince.slice(0, LISTS_SHOWN),
    newSinceUrl: link('/account/lists'),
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
  const readAt = new Map(
    (convs as { id: string; owner_last_read_at: string | null }[]).map((c) => [c.id, c.owner_last_read_at])
  )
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
      `id, name, slug, status, entity_type, tier, tagline, cover_image_path,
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
      ? service
          .from('listing_posts')
          .select('id')
          .eq('listing_id', page.id)
          .eq('status', 'active')
          .gt('ends_at', nowIso)
          .limit(1)
      : Promise.resolve({ data: [], error: null }),
  ])

  const waiting = needsYouItems({
    pageId: page.id,
    messagesUnread,
    receiptsToVerify,
    reviewsToAnswer,
    publicUrl,
    status: page.status,
    canReply: canAccess(page.tier, 'review_response'),
  }).map((n) => ({ label: n.label, detail: n.detail, href: habitLink(n.href, 'owner_weekly') }))

  const checklist = pageChecklist({
    cover: !!page.cover_image_path,
    tagline: !!page.tagline,
    description: descriptionDone(details?.description),
    contact: !!details?.phone || !!details?.website_url,
    cta: !!details?.cta_type,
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

export async function runWeeklyJob(
  service: Service,
  now: Date = new Date(),
  deps: WeeklyDeps = {}
): Promise<WeeklySummary> {
  const summary: WeeklySummary = { due: 0, sent: {}, held: {}, thin: 0, noPage: 0, noEmail: 0, failed: 0 }
  if (!isFeatureEnabled('habits')) return { ...summary, skipped: 'flag_off' }
  if (!unsubscribeReady()) return { ...summary, skipped: 'no_link' }
  if (!postalAddress()) return { ...summary, skipped: 'no_postal' }

  const send = deps.send ?? sendEmail
  const memberOf = deps.memberOf ?? defaultMemberOf
  const loadWeek = deps.loadWeek ?? defaultLoadWeek
  const loadSaved = deps.loadSaved ?? defaultLoadSaved

  const { data, error } = await service
    .from('notification_prefs')
    .select('user_id, timezone, weekly_edit, owner_weekly')
    .or('weekly_edit.eq.true,owner_weekly.eq.true')
    .limit(MAX_RECIPIENTS)
  if (error) throw new Error(`notification_prefs read failed: ${error.message}`)
  const due = ((data ?? []) as PrefRow[]).filter((p) => isEditHour(localClock(now, p.timezone)))
  summary.due = due.length
  if (due.length === 0) return summary

  const share = newWeekShare()
  let catalogRead: Promise<CatalogItem[] | null> | undefined
  const catalog = () => (catalogRead ??= (deps.loadCatalog ?? loadShopCatalog)(service).catch(() => null))
  const savedFrom = new Date(now.getTime() - SAVED_LOOKBACK_MS)

  for (const pref of due) {
    const clock = localClock(now, pref.timezone)
    let member: Member | undefined
    const deliver = async (
      kind: SendKind,
      subject: string,
      email: (f: NonNullable<ReturnType<typeof habitFooter>>) => React.ReactElement
    ) => {
      const footer = habitFooter(pref.user_id, PREF_FOR_KIND[kind])
      if (!footer) return
      member ??= await memberOf(service, pref.user_id).catch(() => ({ email: null, interests: [] }))
      if (!member.email) {
        summary.noEmail++
        return
      }
      const claim = await claimSend(service, { userId: pref.user_id, kind, ref: `${kind}:${clock.date}`, now })
      if (claim !== 'claimed') {
        summary.held[claim] = (summary.held[claim] ?? 0) + 1
        return
      }
      await send({
        to: member.email,
        subject,
        react: email(footer),
        headers: listUnsubscribeHeaders(pref.user_id, PREF_FOR_KIND[kind]),
      })
      summary.sent[kind] = (summary.sent[kind] ?? 0) + 1
    }

    try {
      if (pref.weekly_edit) {
        member ??= await memberOf(service, pref.user_id).catch(() => ({ email: null, interests: [] }))
        const [week, saved, lists] = await Promise.all([
          loadWeek(service, pref.user_id, { interests: member.interests, now, share }),
          loadSaved(service, pref.user_id, { now, from: savedFrom }),
          newOnLists(service, pref.user_id, catalog),
        ])
        const edit = buildEdit(week, saved, lists)
        if (editSectionCount(edit) < MIN_EDIT_SECTIONS) summary.thin++
        else
          await deliver('weekly_edit', WEEKLY_EDIT_SUBJECT, (footer) => (
            <WeeklyEditEmail data={edit} buttonUrl={habitLink('/account', 'weekly_edit')} footer={footer} />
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
