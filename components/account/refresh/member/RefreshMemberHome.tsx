import { Suspense, type ReactNode } from 'react'
import { cookies } from 'next/headers'
import { after } from 'next/server'

import { ForYouGreeting } from '@/components/account/forYou/ForYouGreeting'
import { PicksSkeleton } from '@/components/account/forYou/PicksIsland'
import { TuneChips } from '@/components/account/forYou/TuneChips'
import { WeekRowIsland } from '@/components/account/forYou/WeekRow'
import { WeekSkeleton } from '@/components/account/AccountHomeIslands'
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
import { memberHome, memberTimezone } from '@/lib/account/memberReads'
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
import { ALL_INTERESTS, interestChoices, readSavedInterests } from '@/lib/onboarding/interests'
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
 *   Updated beside it when there is news · More Finds (next Thursday named,
 *   the list ends) · Your Interests (433) · Pick Up Where You Left Off · This
 *   Week Near You · Plan Your Day (414) · Your {Month} (413) · Your Account
 *   rows · footer.
 * That order is "Find, Then Go" (474, founder 2026-12-23): it replaces the
 * 12-20 pick that put Your {Month} above More Finds.
 * Built on the round 2 reads (forYouReads), each block behind its own
 * Suspense boundary. Been There (413) is on the hero and in Your {Month}.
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
      <div id="this-week" className="scroll-mt-24 empty:hidden">
        <Suspense fallback={<WeekSkeleton />}>
          <WeekRowIsland {...reads} offerEdit={offerEdit} />
        </Suspense>
      </div>
      <div id="plan-day-slot" className="scroll-mt-24 empty:hidden">
        <Suspense fallback={null}>
          <PlanDayIsland {...reads} />
        </Suspense>
      </div>
      <div id="your-month-slot" className="scroll-mt-24 empty:hidden">
        <Suspense fallback={null}>
          <YourMonthIsland {...reads} />
        </Suspense>
      </div>
      <AccountRows rows={rows} />
      <MemberFooter />
    </main>
  )
}

/** What goes beside the hero, from the shared reads. */
async function sideFor({ supabase, userId, interests, timezone }: Reads, weekBeside: boolean) {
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
  return sidePlan({ news, week: weekCards, hasPlace: week.hasPlace, city: week.city, weekBeside })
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

/**
 * Found for You and More Finds. `weekBeside` is for a page with no This Week
 * Near You of its own (owners): the week may then sit beside the find.
 */
export async function FindsIsland({ now, weekBeside = false, ...reads }: Reads & { now: Date; weekBeside?: boolean }) {
  const key = interestsKey(reads.interests)
  const [picks, side, month] = await Promise.all([
    picksFor(reads.supabase, reads.userId, key),
    sideFor(reads, weekBeside),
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
      <MoreFinds picks={more} dropLine={dropLine(now, reads.timezone)} />
    </div>
  )
}

/** Your {Month} (413), after they have been out (474). Not rendered when G1 is off. */
export async function YourMonthIsland({ supabase, userId, interests }: Reads) {
  const month = await monthFor(supabase, userId, interestsKey(interests))
  return month.on ? <YourMonth record={month.record} /> : null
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
    interests: readSavedInterests(reads.interests, ALL_INTERESTS.length).map((i) => i.label),
  })
  return card.show ? <PlanYourDay card={card} /> : null
}
