import Link from 'next/link'
import { Suspense, type ReactNode } from 'react'

import { AccountTiles, type AccountTile } from '@/components/account/forYou/AccountTiles'
import { ForYouGreeting, GreetingChipsIsland } from '@/components/account/forYou/ForYouGreeting'
import { LookedAtIsland } from '@/components/account/forYou/LookedAtRows'
import { PicksIsland, PicksSkeleton } from '@/components/account/forYou/PicksIsland'
import { TuneChips } from '@/components/account/forYou/TuneChips'
import { WeekRowIsland } from '@/components/account/forYou/WeekRow'
import { PlacesSkeleton, YourPlacesIsland } from '@/components/account/forYou/YourPlacesIsland'
import { WeekSkeleton } from '@/components/account/AccountHomeIslands'
import { signOutAction } from '@/lib/actions/auth/signOut'
import { greetingDate, greetingLine } from '@/lib/account/greeting'
import { memberHome, memberTimezone } from '@/lib/account/memberReads'
import { discoverForYouOn } from '@/lib/discover/flag'
import { isFeatureEnabled } from '@/lib/env'
import { interestChoices } from '@/lib/onboarding/interests'
import type { createClient } from '@/lib/supabase/server'

type Client = Awaited<ReturnType<typeof createClient>>

/**
 * Tickets 385–389 (My Account round 2, Direction B, founder 2026-12-16): the
 * For You page for members. The order:
 *   greeting (date, city, chips) · Your Pick This Week + More Picks for You ·
 *   Tune Your Picks (a Your Interests row with Change at 3 or more, 433) · Your Places, Updated · Pick Up Where
 *   You Left Off + Because You Looked at · This Week Near You · Your Account
 *   tiles · footer.
 * Each heavy block streams behind its own Suspense boundary and reads once per
 * view (forYouReads). Behind FEATURE_ACCOUNT_FOR_YOU; owners never get it.
 */
export async function ForYouHome({
  supabase,
  userId,
  displayName,
  interests,
  savedCount,
  offerEdit,
  notice,
  tiles,
}: {
  supabase: Client
  userId: string
  displayName: string | null
  interests: string[]
  savedCount: number
  offerEdit: boolean
  /** A claim in review, or a failed claim read: shown under the greeting. */
  notice?: ReactNode
  tiles: AccountTile[]
}) {
  // Read once for the whole page (cached): the greeting needs them now.
  const [timezone, home] = await Promise.all([
    memberTimezone(supabase, userId).catch(() => null),
    memberHome(supabase, userId).catch(() => ({ hasPlace: false, city: null })),
  ])
  const now = new Date()
  const habitsOn = isFeatureEnabled('habits')

  return (
    <main className="max-w-[960px] flex flex-col gap-12">
      <ForYouGreeting
        line={greetingLine(displayName, now, timezone)}
        date={greetingDate(now, timezone)}
        cityName={home.city?.name ?? null}
        notice={notice}
        chips={
          <Suspense fallback={<div className="min-h-[44px]" aria-hidden="true" />}>
            <GreetingChipsIsland
              supabase={supabase}
              userId={userId}
              interests={interests}
              savedCount={savedCount}
              timezone={timezone}
            />
          </Suspense>
        }
      />
      <div id="picks" className="scroll-mt-24 empty:hidden">
        <Suspense fallback={<PicksSkeleton />}>
          <PicksIsland supabase={supabase} userId={userId} interests={interests} />
        </Suspense>
      </div>
      <div id="tune-picks" className="scroll-mt-24">
        <TuneChips initial={interests} choices={interestChoices(discoverForYouOn())} />
      </div>
      <div id="your-places" className="scroll-mt-24">
        <Suspense fallback={<PlacesSkeleton />}>
          <YourPlacesIsland supabase={supabase} userId={userId} interests={interests} savedCount={savedCount} />
        </Suspense>
      </div>
      <Suspense fallback={null}>
        <LookedAtIsland supabase={supabase} userId={userId} interests={interests} />
      </Suspense>
      <div id="this-week" className="scroll-mt-24">
        <Suspense fallback={<WeekSkeleton />}>
          <WeekRowIsland supabase={supabase} userId={userId} interests={interests} timezone={timezone} offerEdit={offerEdit} />
        </Suspense>
      </div>
      <AccountTiles tiles={tiles} />
      <footer className="pt-4 border-t border-hairline flex flex-wrap items-center gap-x-6">
        <Link
          href="/account/settings"
          className="inline-flex min-h-[44px] items-center font-subhead text-sm font-semibold text-charcoal hover:text-brand-black underline underline-offset-2"
        >
          Settings
        </Link>
        {habitsOn && (
          <Link
            href="/account/notifications"
            className="inline-flex min-h-[44px] items-center font-subhead text-sm font-semibold text-charcoal hover:text-brand-black underline underline-offset-2"
          >
            Notifications
          </Link>
        )}
        <form action={signOutAction}>
          <button
            type="submit"
            className="inline-flex min-h-[44px] items-center font-subhead text-sm font-semibold text-red-800 hover:text-red-900 underline underline-offset-2"
          >
            Sign Out
          </button>
        </form>
      </footer>
    </main>
  )
}
