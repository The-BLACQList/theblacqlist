import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'

import { SaturdayPlanner } from '@/components/account/saturday/SaturdayPlanner'
import { CARD_RADIUS } from '@/components/account/refresh/look'
import { interestsKey, picksFor } from '@/lib/account/forYouReads'
import { loadSaturdayDay } from '@/lib/account/saturdayData'
import { DAY_LENGTH_KEYS, type DayLength } from '@/lib/account/saturdayPlanner'
import { isFeatureEnabled } from '@/lib/env'
import { INTERESTS_METADATA_KEY, readSavedInterests } from '@/lib/onboarding/interests'
import { createClient } from '@/lib/supabase/server'
import { getRequestUser } from '@/lib/supabase/requestUser'

export const metadata: Metadata = { title: 'Plan Your Saturday' }
export const dynamic = 'force-dynamic'

interface Props {
  searchParams: Promise<{ length?: string | string[] }>
}

const lengthOf = (v: unknown): DayLength | null => (DAY_LENGTH_KEYS as readonly unknown[]).includes(v) ? (v as DayLength) : null

/** "Saturday, December 26" */
function longLabel(saturday: string): string {
  const [y, m, d] = saturday.split('-').map(Number) as [number, number, number]
  return new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)))
}

/**
 * Ticket 414 (founder 12-20): the Saturday planner. Build a day of one stop
 * to a full day from the member's saves, this week's picks, places near home
 * and that Saturday's events, with times and the travel between; then change
 * any of it and save. Private to the member. Behind FEATURE_ACCOUNT_REFRESH.
 */
export default async function SaturdayPage({ searchParams }: Props) {
  if (!isFeatureEnabled('accountRefresh')) notFound()
  const [supabase, user] = await Promise.all([createClient(), getRequestUser()])
  if (!user) redirect('/sign-in?next=/account/saturday')

  const interests = readSavedInterests(user.user_metadata?.[INTERESTS_METADATA_KEY], 10).map((i) => i.slug)
  const picks = await picksFor(supabase, user.id, interestsKey(interests)).catch(() => ({ cover: null, more: [] }))
  const day = await loadSaturdayDay(supabase, user.id, { cover: picks.cover ?? null, more: picks.more ?? [] })
  const { length } = await searchParams

  if (!day) {
    return (
      <main className="mx-auto grid max-w-[880px] gap-4">
        <h1 className="font-headline text-3xl text-ink">Plan Your Saturday</h1>
        <p role="alert" className={`border border-[#E7E6EB] bg-white p-5 font-subhead text-[15px] text-ink ${CARD_RADIUS}`}>
          We couldn&apos;t load your Saturday. Please try again in a moment.
        </p>
      </main>
    )
  }

  return (
    <main className="mx-auto grid max-w-[880px] gap-5">
      <SaturdayPlanner
        saturday={day.saturday}
        label={longLabel(day.saturday)}
        status={day.status}
        start={day.start}
        mode={day.mode}
        stops={day.stops}
        pool={day.pool}
        origin={day.origin}
        reminder={day.reminder}
        length={lengthOf(Array.isArray(length) ? length[0] : length)}
        ai={isFeatureEnabled('saturdayAi')}
      />
    </main>
  )
}
