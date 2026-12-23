import 'server-only'

import { cache } from 'react'

import {
  accountOneThing,
  monthWindows,
  viewsLevel,
  weekVsLast,
  weekWindows,
  type AccountOneThing,
  type WeekCounts,
  type WeekVsLast,
} from '@/lib/account/refresh/owner'
import { pagePeriodCounts } from '@/lib/analytics/pageCounts'
import { needsYouItems, type NeedsYouItem } from '@/lib/dashboard/home'
import { countReviewsForOwner } from '@/lib/dashboard/homeData'
import { countReceiptsToVerify } from '@/lib/dashboard/receiptsToVerify'
import { isFeatureEnabled } from '@/lib/env'
import { resolveCoverImage } from '@/lib/listings/coverImage'
import { loadFinishData } from '@/lib/listings/finishData'
import { checklistForPage, pageToDos, type PageToDos } from '@/lib/listings/pageToDos'
import { buildEntityUrl } from '@/lib/listings/url'
import { getUnreadMessageCount } from '@/lib/messaging/loaders'
import { activePostLimit, canAccess } from '@/lib/stripe/features'
import type { createClient } from '@/lib/supabase/server'

// Ticket 411 (My Account round 3, owners): the reads behind the owner page
// (412) for the page chosen with pickPageId. Each read fails quiet: a missing
// number beats a broken account page. Owner reads only (their own listing,
// its events and posts) plus published reviews.

type Client = Awaited<ReturnType<typeof createClient>>

export interface OwnerPageFacts {
  id: string
  name: string
  status: string | null
  tier: string | null
  publicUrl: string | null
  /** The cover photo, or null: the card is then set in type (412, B1). */
  coverSrc: string | null
}

export interface OwnerHome {
  page: OwnerPageFacts
  /** O1: the plan-aware Page Strength list, every row a link. Null on a failed read or for events and jobs. */
  todos: PageToDos | null
  /** Messages, reviews, receipts, review status: each linked. */
  needs: NeedsYouItem[]
  oneThing: AccountOneThing
  /** O2. */
  week: WeekVsLast
}

interface PageRow {
  id: string
  name: string
  slug: string
  status: string | null
  entity_type: string
  tier: string | null
  cover_image_path: string | null
  cities: { slug: string } | null
}

const zero = () => 0

/** Published reviews on the page in [from, to). */
async function countReviews(supabase: Client, listingId: string, from: string, to: string): Promise<number> {
  const { count, error } = await supabase
    .from('reviews')
    .select('id', { count: 'exact', head: true })
    .eq('listing_id', listingId)
    .eq('status', 'published')
    .gte('published_at', from)
    .lt('published_at', to)
  return error ? 0 : (count ?? 0)
}

/** Posts that went up (not drafts) in [from, to). */
async function countPosts(supabase: Client, listingId: string, from: string, to: string): Promise<number> {
  const { count, error } = await supabase
    .from('listing_posts')
    .select('id', { count: 'exact', head: true })
    .eq('listing_id', listingId)
    .neq('status', 'draft')
    .gte('starts_at', from)
    .lt('starts_at', to)
  return error ? 0 : (count ?? 0)
}

async function hasActivePost(supabase: Client, listingId: string, nowIso: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('listing_posts')
    .select('id')
    .eq('listing_id', listingId)
    .eq('status', 'active')
    .gt('ends_at', nowIso)
    .limit(1)
  // A failed read suggests nothing about posts rather than the wrong thing (384).
  return error ? true : (data?.length ?? 0) > 0
}

/** O2 for one page: This Week vs Last, and Posts This Month outside it. */
export async function loadWeekVsLast(supabase: Client, listingId: string, tier: string | null, now: Date): Promise<WeekVsLast> {
  const level = viewsLevel({ analytics: canAccess(tier, 'analytics'), advanced: canAccess(tier, 'analytics_advanced') })
  const postsOn = isFeatureEnabled('happeningNow')
  const { thisWeek, lastWeek } = weekWindows(now)
  const { thisMonth, lastMonth } = monthWindows(now)
  const views = (w: { from: string; to: string }) =>
    pagePeriodCounts(listingId, w.from, w.to).then((c) => c.views)
  const [reviewsNow, reviewsBefore, viewsNow, viewsBefore, postsNow, postsBefore] = await Promise.all([
    countReviews(supabase, listingId, thisWeek.from, thisWeek.to),
    countReviews(supabase, listingId, lastWeek.from, lastWeek.to),
    level === 'none' ? null : views(thisWeek).catch(() => null),
    level === 'compare' ? views(lastWeek).catch(() => null) : null,
    postsOn ? countPosts(supabase, listingId, thisMonth.from, thisMonth.to) : null,
    postsOn ? countPosts(supabase, listingId, lastMonth.from, lastMonth.to) : null,
  ])
  const counts: WeekCounts = {
    reviews: { now: reviewsNow, before: reviewsBefore },
    views: viewsNow === null ? null : { now: viewsNow, before: viewsBefore },
    posts: postsNow === null || postsBefore === null ? null : { now: postsNow, before: postsBefore },
  }
  return weekVsLast(counts, level)
}

/**
 * Everything the owner page needs for one of their pages. Null when the page
 * can't be read (or isn't theirs): the page then shows its error line.
 */
export const loadOwnerHome = cache(
  async (supabase: Client, userId: string, pageId: string, now: Date = new Date()): Promise<OwnerHome | null> => {
    const { data, error } = await supabase
      .from('listings')
      .select('id, name, slug, status, entity_type, tier, cover_image_path, cities!listings_city_id_fkey(slug)')
      .eq('id', pageId)
      .eq('owner_user_id', userId)
      .is('deleted_at', null)
      .maybeSingle()
    if (error || !data) return null
    const row = data as unknown as PageRow
    const publicUrl = row.status === 'published' ? buildEntityUrl(row.entity_type, row.cities?.slug, row.slug) : null
    const limit = activePostLimit(row.tier)
    const canPost = isFeatureEnabled('happeningNow') && (limit === null || limit > 0)
    const nowIso = now.toISOString()
    const canReply = canAccess(row.tier, 'review_response')

    const [finish, reviewsToAnswer, messagesUnread, receiptsToVerify, activePost, week] = await Promise.all([
      loadFinishData(supabase, row.id, userId).catch(() => null),
      row.status === 'published' ? countReviewsForOwner(supabase, row.id, canReply, now).catch(zero) : 0,
      isFeatureEnabled('messaging') ? getUnreadMessageCount(supabase).catch(zero) : undefined,
      isFeatureEnabled('ownerReceiptReview') ? countReceiptsToVerify(userId, [row.id]).catch(zero) : undefined,
      canPost ? hasActivePost(supabase, row.id, nowIso) : true,
      loadWeekVsLast(supabase, row.id, row.tier, now).catch(
        (): WeekVsLast => ({ week: [{ key: 'reviews', label: 'New Reviews', value: 0, change: null }], posts: null })
      ),
    ])

    const todos = finish ? pageToDos(checklistForPage(finish, isFeatureEnabled('orderWhereSold')).items, row.id) : null
    const needs = needsYouItems({
      pageId: row.id,
      messagesUnread,
      receiptsToVerify,
      reviewsToAnswer,
      publicUrl,
      status: row.status,
      canReply,
    })
    return {
      page: {
        id: row.id,
        name: row.name,
        status: row.status,
        tier: row.tier,
        publicUrl,
        coverSrc: resolveCoverImage(row.cover_image_path, row.entity_type, row.id).src,
      },
      todos,
      needs,
      oneThing: accountOneThing({ pageId: row.id, needs, todos, canPost, hasActivePost: activePost, now }),
      week,
    }
  }
)
