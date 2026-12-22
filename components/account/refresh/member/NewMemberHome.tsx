import { Suspense, type ReactNode } from 'react'

import { CityAskCard } from '@/components/account/CityAskCard'
import { ForYouGreeting } from '@/components/account/forYou/ForYouGreeting'
import { AccountRows } from '@/components/account/refresh/member/AccountRows'
import { MemberFooter } from '@/components/account/refresh/member/MemberFooter'
import { StartPlaces } from '@/components/account/refresh/member/StartPlaces'
import { greetingDate } from '@/lib/account/greeting'
import { welcomeLine, type AccountRow } from '@/lib/account/refresh/member'
import { loadStartPlaces } from '@/lib/account/refresh/startPlacesData'
import type { createClient } from '@/lib/supabase/server'

type Client = Awaited<ReturnType<typeof createClient>>

/**
 * Ticket 410 (round 3, C's first visit): a member with no home place and no
 * saves. Welcome, one setup card (the city first; interests come after, on
 * the 409 page), A Few Places to Start, and their rows reading None Yet.
 * No city or neighborhood is named anywhere (R04/R05). Saving a city
 * revalidates /account, and the page becomes 409.
 */
export function NewMemberHome({
  supabase,
  displayName,
  timezone,
  notice,
  rows,
}: {
  supabase: Client
  displayName: string | null
  timezone: string | null
  notice?: ReactNode
  rows: AccountRow[]
}) {
  return (
    <main className="flex max-w-[1080px] flex-col gap-12" data-testid="account-refresh-new-member">
      <ForYouGreeting
        line={welcomeLine(displayName)}
        date={greetingDate(new Date(), timezone)}
        cityName={null}
        notice={notice}
        chips={<p className="font-subhead text-base font-semibold text-ink">Let&apos;s find your places.</p>}
      />
      <CityAskCard />
      <Suspense fallback={null}>
        <StartPlacesIsland supabase={supabase} />
      </Suspense>
      <AccountRows rows={rows} />
      <MemberFooter />
    </main>
  )
}

export async function StartPlacesIsland({ supabase }: { supabase: Client }) {
  const places = await loadStartPlaces(supabase).catch(() => [])
  return <StartPlaces places={places} />
}
