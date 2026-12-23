import type { Metadata } from 'next'
import { AnalyticsNew } from '@/components/admin/refresh/AnalyticsNew'
import {
  countByCity,
  countEmptySearches,
  countPlacesListed,
  getEmptySearches,
  readAll,
  readCityRows,
} from '@/lib/admin/analyticsCounts'
import { requireAdmin } from '@/lib/admin/guard'
import { createServiceClient } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Analytics' }

function weekLabel(weeksAgo: number): string {
  const d = new Date()
  d.setDate(d.getDate() - weeksAgo * 7)
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function buildWeeklyBuckets(
  rows: { created_at: string }[],
  numWeeks: number
): { label: string; count: number }[] {
  const now = Date.now()
  const MS_PER_WEEK = 7 * 24 * 60 * 60 * 1000
  const buckets = Array.from({ length: numWeeks }, (_, i) => ({
    label: weekLabel(numWeeks - 1 - i),
    count: 0,
  }))

  for (const row of rows) {
    const ageMs = now - new Date(row.created_at).getTime()
    const weeksAgo = Math.floor(ageMs / MS_PER_WEEK)
    const idx = numWeeks - 1 - weeksAgo
    if (idx >= 0 && idx < numWeeks) {
      buckets[idx]!.count++
    }
  }
  return buckets
}

function buildPublishedWeeklyBuckets(
  rows: { published_at: string }[],
  numWeeks: number
): { label: string; count: number }[] {
  const now = Date.now()
  const MS_PER_WEEK = 7 * 24 * 60 * 60 * 1000
  const buckets = Array.from({ length: numWeeks }, (_, i) => ({
    label: weekLabel(numWeeks - 1 - i),
    count: 0,
  }))
  for (const row of rows) {
    const ageMs = now - new Date(row.published_at).getTime()
    const weeksAgo = Math.floor(ageMs / MS_PER_WEEK)
    const idx = numWeeks - 1 - weeksAgo
    if (idx >= 0 && idx < numWeeks) {
      buckets[idx]!.count++
    }
  }
  return buckets
}

export default async function AdminAnalyticsPage() {
  await requireAdmin()
  // Counts across every member, so they read past row security: the admin's own
  // login sees one profile, its own. requireAdmin() above is the gate.
  const service = createServiceClient()

  const now = new Date()
  const since7d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString()
  const since56d = new Date(now.getTime() - 56 * 24 * 60 * 60 * 1000).toISOString()
  const since90d = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000).toISOString()

  const [
    totalUsersResult,
    recentProfilesResult,
    topListingsResult,
    jobLogResult,
    recentListingsResult,
    cityRows,
  ] = await Promise.all([
    service.from('profiles').select('id', { count: 'exact', head: true }),

    readAll<{ created_at: string }>((from, to) =>
      service
        .from('profiles')
        .select('created_at')
        .gte('created_at', since56d)
        .order('created_at', { ascending: true })
        .order('id')
        .range(from, to)
    ),

    // New functions not yet in generated types — cast through any
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (service as any).rpc('get_top_listings_by_views', { limit_n: 10, days_back: 30 }),

    // analytics_job_log not yet in generated types — cast through any
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (service.from('analytics_job_log' as any) as any)
      .select('run_date, listings_processed, duration_ms, status, created_at')
      .order('created_at', { ascending: false })
      .limit(5),

    // New listings per week — last 90 days (for listing growth chart)
    readAll<{ published_at: string | null }>((from, to) =>
      service
        .from('listings')
        .select('published_at')
        .eq('status', 'published')
        .is('deleted_at', null)
        .gte('published_at', since90d)
        .not('published_at', 'is', null)
        .order('id')
        .range(from, to)
    ),

    // City leaderboard: every published listing, not the first 1,000 (ticket 427)
    readCityRows(service),
  ])

  const totalUsers = totalUsersResult.count ?? 0

  const recentProfiles = recentProfilesResult
  const weeklyBuckets = buildWeeklyBuckets(recentProfiles, 8)

  const topListings = ((topListingsResult.data as unknown) ?? []) as {
    listing_id: string
    listing_name: string
    city_name: string | null
    total_views: number
  }[]

  const jobLog = ((jobLogResult.data as unknown) ?? []) as {
    run_date: string
    listings_processed: number
    duration_ms: number | null
    status: string
    created_at: string
  }[]

  // Listing growth — new listings per week over last 13 weeks
  const recentListings = recentListingsResult as { published_at: string }[]
  const listingGrowthBuckets = buildPublishedWeeklyBuckets(recentListings, 13)

  const cityCounts = countByCity(cityRows)

  const since30d = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString()
  const [places, emptySearches7d, topEmpty] = await Promise.all([
    countPlacesListed(),
    countEmptySearches(since7d),
    getEmptySearches(since30d),
  ])

  return (
    <AnalyticsNew
      data={{
        members: totalUsers,
        places,
        emptySearches7d,
        topEmpty,
        topPages: topListings.slice(0, 5).map((l) => ({
          id: l.listing_id,
          name: l.listing_name,
          city: l.city_name,
          views: l.total_views,
        })),
        topCities: cityCounts.slice(0, 5),
        memberWeeks: weeklyBuckets,
        placeWeeks: listingGrowthBuckets,
        runs: jobLog,
      }}
    />
  )
}
