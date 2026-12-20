import Link from 'next/link'
import { Suspense, type ReactNode } from 'react'
import { after } from 'next/server'

import { ForYouGreeting } from '@/components/account/forYou/ForYouGreeting'
import { PicksSkeleton } from '@/components/account/forYou/PicksIsland'
import { TuneChips } from '@/components/account/forYou/TuneChips'
import { WeekRow } from '@/components/account/forYou/WeekRow'
import { WeekSkeleton } from '@/components/account/AccountHomeIslands'
import { WeeklyEditCard } from '@/components/account/WeeklyEditCard'
import { AccountRows } from '@/components/account/refresh/member/AccountRows'
import { FoundForYou } from '@/components/account/refresh/member/FoundForYou'
import { MoreFinds } from '@/components/account/refresh/member/MoreFinds'
import { PickUpSquares } from '@/components/account/refresh/member/PickUpSquares'
import { FOCUS_RING } from '@/components/account/refresh/look'
import { signOutAction } from '@/lib/actions/auth/signOut'
import { dayOf, greetingDate, greetingLine } from '@/lib/account/greeting'
import { interestsKey, lookedFor, picksFor, placesFor, weekFor } from '@/lib/account/forYouReads'
import { memberHome, memberSavedIds, memberTimezone } from '@/lib/account/memberReads'
import { TUNE_UNTIL } from '@/lib/account/picks'
import {
  dropLine,
  memberNote,
  onePhotoEach,
  sidePlan,
  type AccountRow,
  type SideItem,
} from '@/lib/account/refresh/member'
import { bumpVisit } from '@/lib/account/sinceLastCameData'
import { WEEK_CARD_LABEL } from '@/lib/account/yourWeek'
import { isFeatureEnabled } from '@/lib/env'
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
 *   Tune Your Picks (under 3 interests) · Pick Up Where You Left Off as
 *   squares · This Week Near You · Your Account rows · footer.
 * Built on the round 2 reads (forYouReads), each block behind its own
 * Suspense boundary. 413 (Your {Month}) and 414 (Plan Your Saturday) fill in
 * below Pick Up later.
 */
export async function RefreshMemberHome({
  supabase,
  userId,
  displayName,
  interests,
  notice,
  rows,
  offerEdit,
}: {
  supabase: Client
  userId: string
  displayName: string | null
  interests: string[]
  notice?: ReactNode
  rows: AccountRow[]
  offerEdit: boolean
}) {
  const [timezone, home] = await Promise.all([
    memberTimezone(supabase, userId).catch(() => null),
    memberHome(supabase, userId).catch(() => ({ hasPlace: false, city: null })),
  ])
  const now = new Date()
  const reads: Reads = { supabase, userId, interests, timezone }
  const habitsOn = isFeatureEnabled('habits')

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
      {interests.length < TUNE_UNTIL && (
        <div id="tune-picks" className="scroll-mt-24">
          <TuneChips initial={interests} />
        </div>
      )}
      <Suspense fallback={null}>
        <PickUpIsland {...reads} />
      </Suspense>
      <div id="this-week" className="scroll-mt-24 empty:hidden">
        <Suspense fallback={<WeekSkeleton />}>
          <WeekBelowIsland {...reads} offerEdit={offerEdit} />
        </Suspense>
      </div>
      <AccountRows rows={rows} />
      <footer className="flex flex-wrap items-center gap-x-6 border-t border-hairline pt-4">
        {habitsOn && (
          <Link
            href="/account/notifications"
            className={`inline-flex min-h-11 items-center font-subhead text-sm font-semibold text-charcoal underline underline-offset-2 hover:text-ink ${FOCUS_RING}`}
          >
            Notifications
          </Link>
        )}
        <form action={signOutAction}>
          <button
            type="submit"
            className={`inline-flex min-h-11 items-center font-subhead text-sm font-semibold text-red-800 underline underline-offset-2 hover:text-red-900 ${FOCUS_RING}`}
          >
            Sign Out
          </button>
        </form>
      </footer>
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
    label: c.kind === 'event' ? dayOf(c.sortAt, timezone) : WEEK_CARD_LABEL[c.kind],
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
  const [picks, { side }] = await Promise.all([
    picksFor(reads.supabase, reads.userId, interestsKey(reads.interests)),
    sideFor(reads),
  ])
  // Your Places reads Since You Last Came, so this block moves the visit
  // window on after the response, as YourPlacesIsland did (388).
  after(() => bumpVisit(createServiceClient(), reads.userId))
  // R06: each photo once, in page order: the hero, beside it, then More Finds.
  const seen = new Set<string>()
  const hero = onePhotoEach(picks.cover ? [picks.cover] : [], seen)
  const sideItems = onePhotoEach(side.items, seen)
  const more = onePhotoEach(picks.more, seen)
  return (
    <div className="flex flex-col gap-12 empty:hidden">
      <FoundForYou pick={hero[0] ?? null} side={{ ...side, items: sideItems }} />
      <MoreFinds picks={more} dropLine={dropLine(now, reads.timezone)} />
    </div>
  )
}

export async function PickUpIsland(reads: Reads) {
  const looked = await lookedFor(reads.supabase, reads.userId, interestsKey(reads.interests))
  return <PickUpSquares places={looked.viewed} />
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
