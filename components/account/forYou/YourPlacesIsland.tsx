import { after } from 'next/server'

import { YourPlaces } from '@/components/account/forYou/YourPlaces'
import { Skeleton } from '@/components/ui/skeleton'
import { bumpVisit } from '@/lib/account/sinceLastCameData'
import { interestsKey, placesFor } from '@/lib/account/forYouReads'
import { createServiceClient, type createClient } from '@/lib/supabase/server'

// Ticket 388 (My Account round 2): Your Places, Updated streams in behind its
// own Suspense boundary. It reads Since You Last Came, so it is now the block
// that moves the visit window on, after the response (as NotesIsland did for
// members): this render shows the window it read. Behind
// FEATURE_ACCOUNT_FOR_YOU, members only.

type Client = Awaited<ReturnType<typeof createClient>>

export async function YourPlacesIsland({
  supabase,
  userId,
  interests,
  savedCount,
}: {
  supabase: Client
  userId: string
  interests: string[]
  savedCount: number
}) {
  const data = await placesFor(supabase, userId, interestsKey(interests))
  after(() => bumpVisit(createServiceClient(), userId))
  return <YourPlaces data={data} savedCount={savedCount} />
}

export function PlacesSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true">
      <span className="sr-only" role="status">
        Loading Your Places
      </span>
      <Skeleton className="h-7 w-56 bg-hairline" />
      <div className="flex gap-4 overflow-hidden">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="aspect-[3/2] w-[64vw] max-w-[280px] shrink-0 rounded-[6px] bg-hairline sm:w-[250px]" />
        ))}
      </div>
    </div>
  )
}
