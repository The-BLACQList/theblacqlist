import { Suspense, type ReactNode } from 'react'
import { cookies } from 'next/headers'
import { after } from 'next/server'

import { ForYouGreeting } from '@/components/account/forYou/ForYouGreeting'
import { PicksSkeleton } from '@/components/account/forYou/PicksIsland'
import { TuneChips } from '@/components/account/forYou/TuneChips'
import { WeekRow } from '@/components/account/forYou/WeekRow'
import { WeekSkeleton } from '@/components/account/AccountHomeIslands'
import { WeeklyEditCard } from '@/components/account/WeeklyEditCard'
import { AccountRows } from '@/components/account/refresh/member/AccountRows'
import { FoundForYou } from '@/components/account/refresh/member/FoundForYou'
import { MemberFooter } from '@/components/account/refresh/member/MemberFooter'
import { MoreFinds } from '@/components/account/refresh/member/MoreFinds'
import { NewMemberHome } from '@/components/account/refresh/member/NewMemberHome'
import { PickUpSquares } from '@/components/account/refresh/member/PickUpSquares'
import { PlanYourDay } from '@/components/account/refresh/member/PlanYourDay'
import { YourMonth } from '@/components/account/refresh/member/YourMonth'
import { dayOf, greetingDate, greetingLine } from '@/lib/account/greeting'
import { interestsKey, lookedFor, monthFor, picksFor, placesFor, weekFor } from '@/lib/account/forYouReads'
import { memberHome, memberSavedIds, memberTimezone } from '@/lib/account/memberReads'
import {
  dropLine,
  isNewMember,
  memberNote,
  onePhotoEach,
  sidePlan,
  type AccountRow,
  type SideItem,
} from '@/lib/account/refresh/member'
import { bumpVisit } from '@/lib/account/sinceLastCameData'
import { loadDayCard } from '@/lib/account/dayPlanData'
import { PLAN_HIDE_COOKIE, readPlanHide } from '@/lib/account/planHide'
import { keepPick } from '@/lib/account/yourMonthData'
import { WEEK_CARD_LABEL } from '@/lib/account/yourWeek'
import { discoverForYouOn } from '@/lib/discover/flag'
import { interestChoices } from '@/lib/onboarding/interests'
import { createServiceClient, type createClient } from '@/lib/supabase/server'

type Client = Awaited<ReturnType<typeof createClient>>
interface Reads {
  supabase: Client
  userId: string
  interests: string[]
  timezone: string | null
}

/**
 * Ticket 409 (My Account round 3, members C; founder 2026-12-19). With
 * FEATURE_ACCOUNT_REFRESH on, active members get, in order:
 *   greeting (one line from their data) · Found for You, with Your Places,
 *   Updated beside it · More Finds (next Thursday named, the list ends) ·
 *   Tune Your Picks (a Your Interests row with Change at 3 or more, 433) · Pick Up Where You Left Off as
 *   squares · This Week Near You · Your Account rows · footer.
 * Built on the round 2 reads (forYouReads), each block behind its own
 * Suspense boundary. 413: Your {Month} between the hero and More Finds
 * (founder 12-20), and Been There on the hero. 414: Plan Your Day after
 * Pick Up, before This Week Near You (Creative's board, r3 v2).
 * Ticket 410: a member with no home place and no saves gets NewMemberHome
 * instead, until a city is saved.
 */
export async function RefreshMemberHome({
  supabase,
  userId,
  displayName,
  interests,
  notice,
  rows,
  offerEdit,
  savedCount,
}: {
  supabase: Client
  userId: string
  displayName: string | null
  interests: string[]
  notice?: ReactNode
  rows: AccountRow[]
  offerEdit: boolean
  savedCount: number
}) {
  const [timezone, home] = await Promise.all([
    memberTimezone(supabase, userId).catch(() => null),
    memberHome(supabase, userId).catch(() => ({ hasPlace: false, city: null })),
  ])
  const now = new Date()
  const reads: Reads = { supabase, userId, interests, timezone }
  if (isNewMember({ hasPlace: home.hasPlace, savedCount })) {
    return <NewMemberHome supabase={supabase} displayName={displayName} timezone={timezone} notice={notice} rows={rows} />
  }

  return (
    <main className="flex max-w-[1080px] flex-col gap-12" data-testid="account-refresh-member">
      <ForYouGreeting
        line={greetingLine(displayName, now, timezone)}
        date={greetingDate(now, timezone)}
        cityName={home.city?.name ?? null}
        notice={notice}
        chips={
          <Suspense fallback={<p className="min-h-6" aria-hidden="true" />}>
            <MemberNoteIsland {...reads} />
          </Suspense>
        }
      />
      <div id="picks" className="scroll-mt-24 empty:hidden">
        <Suspense fallback={<PicksSkeleton />}>
          <FindsIsland {...reads} now={now} />
        </Suspense>
      </div>
      <div id="tune-picks" className="scroll-mt-24">
        <TuneChips initial={interests} choices={interestChoices(discoverForYouOn())} />
      </div>
      <Suspense fallback={null}>
        <PickUpIsland {...reads} />
      </Suspense>
      <div id="plan-day-slot" className="scroll-mt-24 empty:hidden">
        <Suspense fallback={null}>
          <PlanDayIsland {...reads} />
        </Suspense>
      </div>
      <div id="this-week" className="scroll-mt-24 empty:hidden">
        <Suspense fallback={<WeekSkeleton />}>
          <WeekBelowIsland {...reads} offerEdit={offerEdit} />
        </Suspense>
      </div>
      <AccountRows rows={rows} />
      <MemberFooter />
    </main>
  )
}

/** What goes beside the hero, from the shared reads. */
async function sideFor({ supabase, userId, interests, timezone }: Reads) {
  const key = interestsKey(interests)
  const [places, week] = await Promise.all([placesFor(supabase, userId, key), weekFor(supabase, userId, key)])
  const news: SideItem[] = places.places.flatMap((p) =>
    p.news ? [{ key: p.listingId, label: p.news.label, title: p.news.title, place: p.name, href: p.news.href, imageSrc: p.imageSrc }] : []
  )
  const weekCards: SideItem[] = (week.hero ? [week.hero, ...week.more] : []).map((c) => ({
    key: c.key,
    label: c.kind === 'event' ? dayOf(c.sortAt, c.timezone ?? timezone) : WEEK_CARD_LABEL[c.kind],
    title: c.title,
    place: c.listingName,
    href: c.href,
    imageSrc: c.imageSrc,
  }))
  return { places, week, side: sidePlan({ news, week: weekCards, hasPlace: week.hasPlace, city: week.city }) }
}

export async function MemberNoteIsland(reads: Reads) {
  const [picks, { places }] = await Promise.all([
    picksFor(reads.supabase, reads.userId, interestsKey(reads.interests)),
    placesFor(reads.supabase, reads.userId, interestsKey(reads.interests)).then((places) => ({ places })),
  ])
  const note = memberNote({
    updated: places.updated,
    finds: (picks.cover ? 1 : 0) + picks.more.length,
  })
  return (
    <p className="font-subhead text-base font-semibold text-ink" data-testid="member-note">
      {note}
    </p>
  )
}

export async function FindsIsland({ now, ...reads }: Reads & { now: Date }) {
  const key = interestsKey(reads.interests)
  const [picks, { side }, month] = await Promise.all([
    picksFor(reads.supabase, reads.userId, key),
    sideFor(reads),
    monthFor(reads.supabase, reads.userId, key),
  ])
  // Your Places reads Since You Last Came, so this block moves the visit
  // window on after the response, as YourPlacesIsland did (388).
  after(() => bumpVisit(createServiceClient(), reads.userId))
  // 413: keep this week's pick for Your {Month}, once, unless G1 is off.
  const cover = picks.cover
  if (month.on && cover && !month.currentKept) {
    after(() => keepPick(createServiceClient(), reads.userId, cover.listingId, month.pickWeek))
  }
  // R06: each photo once, in page order: the hero, beside it, then More Finds.
  const seen = new Set<string>()
  const hero = onePhotoEach(picks.cover ? [picks.cover] : [], seen)
  const sideItems = onePhotoEach(side.items, seen)
  const more = onePhotoEach(picks.more, seen)
  return (
    <div className="flex flex-col gap-12 empty:hidden">
      <FoundForYou
        pick={hero[0] ?? null}
        side={{ ...side, items: sideItems }}
        been={month.on ? { pickWeek: month.pickWeek, stamp: month.currentStamp } : null}
      />
      {/* 413: Your {Month} above More Finds (founder 12-20). Not rendered when G1 is off. */}
      {month.on && <YourMonth record={month.record} />}
      <MoreFinds picks={more} dropLine={dropLine(now, reads.timezone)} />
    </div>
  )
}

export async function PickUpIsland(reads: Reads) {
  const looked = await lookedFor(reads.supabase, reads.userId, interestsKey(reads.interests))
  return <PickUpSquares places={looked.viewed} />
}

/** Plan Your Day (414): the next plan and up to 2 more, or date chips to plan one. Hide This Card is a cookie. */
export async function PlanDayIsland(reads: Reads) {
  const [picks, jar] = await Promise.all([picksFor(reads.supabase, reads.userId, interestsKey(reads.interests)), cookies()])
  const card = await loadDayCard(reads.supabase, reads.userId, {
    cover: picks.cover,
    more: picks.more,
    hiddenUntil: readPlanHide(jar.get(PLAN_HIDE_COOKIE)?.value),
  })
  return card.show ? <PlanYourDay card={card} /> : null
}

/** This Week Near You, unless it already went beside the hero. */
export async function WeekBelowIsland({ offerEdit, ...reads }: Reads & { offerEdit: boolean }) {
  const [{ week, side }, saved] = await Promise.all([
    sideFor(reads),
    memberSavedIds(reads.supabase, reads.userId).catch(() => [] as string[]),
  ])
  // The Weekly Edit offer (361) stays on the page either way.
  if (side.weekTaken) return offerEdit ? <WeeklyEditCard /> : null
  return <WeekRow week={week} savedIds={new Set(saved)} timezone={reads.timezone} offerEdit={offerEdit} />
}
