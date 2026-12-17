import { PickCard } from '@/components/account/forYou/PickCard'
import { CardCarousel } from '@/components/home/CardCarousel'
import type { Pick } from '@/lib/account/picks'

/**
 * Ticket 386: More Picks for You, the four picks after the cover as a swipe
 * row of wide cards (the shared CardCarousel: swipe, arrows, keys). The stamp
 * says when they change: the pick week turns over on Thursday (pickWeekOf).
 */
export function MorePicks({ picks }: { picks: Pick[] }) {
  if (picks.length === 0) return null
  return (
    <section aria-labelledby="more-picks-heading" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="more-picks-heading" className="font-headline text-[28px] leading-tight text-ink">
          More Picks for You
        </h2>
        <p className="rounded-full border border-hairline px-3 py-1 font-subhead text-xs font-semibold text-charcoal">
          New Picks Every Thursday
        </p>
      </div>
      <CardCarousel ariaLabel="More Picks for You" itemClassName="w-[80vw] max-w-[360px] sm:w-[340px]">
        {picks.map((p) => (
          <PickCard key={p.listingId} pick={p} />
        ))}
      </CardCarousel>
    </section>
  )
}
