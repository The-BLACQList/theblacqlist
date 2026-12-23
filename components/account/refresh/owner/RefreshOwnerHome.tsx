import { Suspense, type ReactNode } from 'react'

import { ForYouGreeting } from '@/components/account/forYou/ForYouGreeting'
import { PicksSkeleton } from '@/components/account/forYou/PicksIsland'
import { AccountRows } from '@/components/account/refresh/member/AccountRows'
import { MemberFooter } from '@/components/account/refresh/member/MemberFooter'
import { FindsIsland, PlanDayIsland, YourMonthIsland } from '@/components/account/refresh/member/RefreshMemberHome'
import { OwnerCoverCard } from '@/components/account/refresh/owner/OwnerCoverCard'
import { ThenWhenYouHaveTime } from '@/components/account/refresh/owner/ThenWhenYouHaveTime'
import { greetingDate, greetingLine } from '@/lib/account/greeting'
import { memberTimezone } from '@/lib/account/memberReads'
import type { AccountRow } from '@/lib/account/refresh/member'
import { oneThingStepId, ownerNote, thenItems, type OwnerBlock } from '@/lib/account/refresh/owner'
import type { OwnerHome } from '@/lib/account/refresh/ownerData'
import type { createClient } from '@/lib/supabase/server'

type Client = Awaited<ReturnType<typeof createClient>>

/**
 * Ticket 412 (My Account round 3, owners, Blend 1; founder 2026-12-19). With
 * FEATURE_ACCOUNT_REFRESH on, owners get, in order:
 *   greeting (one line from their data) · the cover card (cover or No Cover
 *   Photo Yet, One Thing Today, This Week vs Last) · Then, When You Have Time
 *   (the other Needs You items, Your Page with every to-do linked) · the
 *   member half (Found for You, More Finds, Plan Your Day, Your {Month}: 474) ·
 *   Your Account rows with Business Home · footer.
 * The page is the one picked in the menu (pickPageId). O1 and O2 each have an
 * off switch here (a cookie), and hiding one hides it on the whole page (D3).
 */
export async function RefreshOwnerHome({
  supabase,
  userId,
  displayName,
  interests,
  notice,
  rows,
  home,
  hidden,
}: {
  supabase: Client
  userId: string
  displayName: string | null
  interests: string[]
  notice?: ReactNode
  rows: AccountRow[]
  home: OwnerHome
  hidden: ReadonlySet<OwnerBlock>
}) {
  const timezone = await memberTimezone(supabase, userId).catch(() => null)
  const now = new Date()
  const o1Hidden = hidden.has('o1')
  const week = hidden.has('o2') ? null : home.week
  // O1's bar in the no-cover slot: shown until the page is complete (then the
  // next goal is a post, not another bar).
  const slotTodos = !o1Hidden && home.todos && home.todos.open.length > 0 ? home.todos : null

  return (
    <main className="flex max-w-[1080px] flex-col gap-12" data-testid="account-refresh-owner">
      <ForYouGreeting
        line={greetingLine(displayName, now, timezone)}
        date={greetingDate(now, timezone)}
        cityName={null}
        notice={notice}
        chips={
          <p className="font-subhead text-base font-semibold text-ink" data-testid="owner-note">
            {ownerNote({ needs: home.needs, week })}
          </p>
        }
      />
      <OwnerCoverCard page={home.page} oneThing={home.oneThing} todos={slotTodos} week={week} />
      <ThenWhenYouHaveTime
        pageName={home.page.name}
        items={thenItems(home.needs, home.oneThing)}
        todos={home.todos}
        o1Hidden={o1Hidden}
        coverShown={Boolean(home.page.coverSrc)}
        leaveOut={oneThingStepId(home.oneThing, home.todos)}
      />
      <div id="picks" className="scroll-mt-24 empty:hidden">
        <Suspense fallback={<PicksSkeleton />}>
          <FindsIsland supabase={supabase} userId={userId} interests={interests} timezone={timezone} now={now} weekBeside />
        </Suspense>
      </div>
      {/* 414: owners plan their days too, under their finds, as on the member page. */}
      <div id="plan-day-slot" className="scroll-mt-24 empty:hidden">
        <Suspense fallback={null}>
          <PlanDayIsland supabase={supabase} userId={userId} interests={interests} timezone={timezone} />
        </Suspense>
      </div>
      <div id="your-month-slot" className="scroll-mt-24 empty:hidden">
        <Suspense fallback={null}>
          <YourMonthIsland supabase={supabase} userId={userId} interests={interests} timezone={timezone} />
        </Suspense>
      </div>
      <AccountRows rows={rows} />
      <MemberFooter />
    </main>
  )
}
