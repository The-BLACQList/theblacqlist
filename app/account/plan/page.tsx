import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { notFound, redirect } from 'next/navigation'

import { DayPlanner } from '@/components/account/plan/DayPlanner'
import { CARD_RADIUS } from '@/components/account/refresh/look'
import { interestsKey, picksFor } from '@/lib/account/forYouReads'
import { loadPlanDay } from '@/lib/account/dayPlanData'
import { daysBetween, isDateKey } from '@/lib/account/planDay'
import { PLAN_NEAR_COOKIE, readPlanNear } from '@/lib/account/planNear'
import { isFeatureEnabled } from '@/lib/env'
import { ALL_INTERESTS, INTERESTS_METADATA_KEY, readSavedInterests } from '@/lib/onboarding/interests'
import { createClient } from '@/lib/supabase/server'
import { getRequestUser } from '@/lib/supabase/requestUser'

export const metadata: Metadata = { title: 'Plan Your Day' }
export const dynamic = 'force-dynamic'

interface Props {
  searchParams: Promise<{ date?: string | string[]; build?: string | string[]; ask?: string | string[] }>
}

const first = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v)

/**
 * Ticket 414 (founder 12-20): Plan Your Day. Any date from Today to Today +
 * 30, inside a From–Until window and around Busy times: build a day of one
 * stop to a full day from the member's saves, this week's picks, places near
 * home and that date's events, with times and the travel between; then change
 * any of it and save. Private to the member. Behind FEATURE_ACCOUNT_REFRESH.
 */
export default async function PlanYourDayPage({ searchParams }: Props) {
  if (!isFeatureEnabled('accountRefresh')) notFound()
  const params = await searchParams
  const date = first(params.date)
  const wanted = isDateKey(date) ? date : null
  const [supabase, user] = await Promise.all([createClient(), getRequestUser()])
  if (!user) redirect(`/sign-in?next=${encodeURIComponent(wanted ? `/account/plan?date=${wanted}` : '/account/plan')}`)

  const chosen = readSavedInterests(user.user_metadata?.[INTERESTS_METADATA_KEY], ALL_INTERESTS.length)
  const interests = chosen.map((i) => i.slug)
  const picks = await picksFor(supabase, user.id, interestsKey(interests)).catch(() => ({ cover: null, more: [] }))
  // Where they are, when this browser shared it (founder 12-20); else their area.
  const near = readPlanNear((await cookies()).get(PLAN_NEAR_COOKIE)?.value)
  const day = await loadPlanDay(supabase, user.id, { date: wanted, cover: picks.cover ?? null, more: picks.more ?? [], near, interests: chosen.map((i) => i.label) })

  if (!day) {
    return (
      <main className="mx-auto grid max-w-[880px] gap-4">
        <h1 className="font-headline text-3xl text-ink">Plan Your Day</h1>
        <p role="alert" className={`border border-[#E7E6EB] bg-white p-5 font-subhead text-[15px] text-ink ${CARD_RADIUS}`}>
          We couldn&apos;t load your plan. Please try again in a moment.
        </p>
      </main>
    )
  }

  // A ?date= that couldn't be opened: already passed, or more than 30 days out.
  const asked = wanted && wanted !== day.date ? (daysBetween(day.today, wanted) < 0 ? 'passed' : 'not-open') : null

  return (
    <main className="mx-auto grid max-w-[880px] gap-5">
      <DayPlanner
        date={day.date}
        today={day.today}
        now={day.now}
        saved={day.saved}
        start={day.start}
        until={day.until}
        busy={day.busy}
        mode={day.mode}
        stops={day.stops}
        pool={day.pool}
        origin={day.origin}
        from={day.from}
        reminder={day.reminder}
        upcoming={day.upcoming}
        build={first(params.build) === '1' && wanted === day.date}
        ask={first(params.ask) === '1' && wanted === day.date}
        asked={asked}
        hoursChanged={day.hoursChanged}
        ai={isFeatureEnabled('planAi')}
      />
    </main>
  )
}
