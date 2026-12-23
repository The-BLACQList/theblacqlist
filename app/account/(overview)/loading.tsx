import { PicksSkeleton } from '@/components/account/forYou/PicksIsland'
import { Skeleton } from '@/components/ui/skeleton'

/** /account skeleton (474): the light greeting, then the finds, in the page's own shapes. */
export default function AccountLoading() {
  return (
    <main className="flex max-w-[1080px] flex-col gap-12" aria-busy="true">
      <span className="sr-only" role="status">
        Loading your account
      </span>
      <div className="flex flex-col gap-4">
        <div>
          <Skeleton className="h-4 w-44 bg-hairline" />
          <Skeleton className="mt-3 h-10 w-3/4 max-w-[420px] bg-hairline" />
        </div>
        <Skeleton className="h-6 w-full max-w-[320px] bg-hairline" />
      </div>
      <PicksSkeleton />
    </main>
  )
}
