import { MorePicks } from '@/components/account/forYou/MorePicks'
import { PickCover } from '@/components/account/forYou/PickCover'
import { Skeleton } from '@/components/ui/skeleton'
import { interestsKey, picksFor } from '@/lib/account/forYouReads'
import type { createClient } from '@/lib/supabase/server'

// Ticket 386 (My Account round 2): Your Pick This Week and More Picks for You
// stream in behind their own Suspense boundary, like the other heavy blocks
// (383). loadPicks never throws, and the greeting chips (389) share its answer; with no picks, nothing shows and no gap is
// left. Behind FEATURE_ACCOUNT_FOR_YOU, members only.

type Client = Awaited<ReturnType<typeof createClient>>

export async function PicksIsland({
  supabase,
  userId,
  interests,
}: {
  supabase: Client
  userId: string
  interests: string[]
}) {
  const { cover, more } = await picksFor(supabase, userId, interestsKey(interests))
  if (!cover) return null
  return (
    <div className="flex flex-col gap-12">
      <PickCover pick={cover} />
      <MorePicks picks={more} />
    </div>
  )
}

export function PicksSkeleton() {
  return (
    <div className="flex flex-col gap-12" aria-busy="true">
      <span className="sr-only" role="status">
        Loading Your Picks
      </span>
      <Skeleton className="h-64 rounded-2xl bg-hairline" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-36 rounded-xl bg-hairline" />
        ))}
      </div>
    </div>
  )
}
