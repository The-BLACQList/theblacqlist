import { CardCarousel } from '@/components/home/CardCarousel'
import { BusinessDraftLink, ResumeCard } from '@/components/account/ResumeCard'
import { PlaceRowCard } from '@/components/account/forYou/PlaceRowCard'
import { interestsKey, lookedFor } from '@/lib/account/forYouReads'
import type { LookedAt } from '@/lib/account/lookedAt'
import type { createClient } from '@/lib/supabase/server'

type Client = Awaited<ReturnType<typeof createClient>>

/**
 * Ticket 389 (My Account round 2): Pick Up Where You Left Off as a strip of
 * the places they looked at, each with Save, and Because You Looked at {X}:
 * more in that place's category. The Add Your Business draft stays on top of
 * the strip. Nothing to show, no section and no gap.
 */
export function LookedAtRows({ looked }: { looked: LookedAt }) {
  return (
    <div className="flex flex-col gap-12 empty:hidden">
      {looked.viewed.length > 0 ? (
        <section aria-labelledby="resume-heading" className="flex flex-col gap-4">
          <div>
            <h2 id="resume-heading" className="font-headline text-[26px] leading-tight text-ink">
              Pick Up Where You Left Off
            </h2>
            <p className="mt-1 font-subhead text-sm text-charcoal">Places you looked at lately. Save the ones to keep.</p>
          </div>
          <BusinessDraftLink />
          <CardCarousel ariaLabel="Pick Up Where You Left Off" itemClassName="w-[56vw] max-w-[240px] sm:w-[220px]">
            {looked.viewed.map((p) => (
              <PlaceRowCard key={p.listingId} place={p} sizes="(max-width: 640px) 56vw, 220px" />
            ))}
          </CardCarousel>
        </section>
      ) : (
        // No places to pick up: the draft alone, as before (363).
        <ResumeCard items={[]} />
      )}
      {looked.because && (
        <section aria-labelledby="because-heading" className="flex flex-col gap-4">
          <h2 id="because-heading" className="font-headline text-[26px] leading-tight text-ink">
            Because You Looked at {looked.because.anchor}
          </h2>
          <CardCarousel ariaLabel={`Because You Looked at ${looked.because.anchor}`} itemClassName="w-[64vw] max-w-[280px] sm:w-[250px]">
            {looked.because.places.map((p) => (
              <PlaceRowCard key={p.listingId} place={p} sizes="(max-width: 640px) 64vw, 250px" />
            ))}
          </CardCarousel>
        </section>
      )}
    </div>
  )
}

export async function LookedAtIsland({
  supabase,
  userId,
  interests,
}: {
  supabase: Client
  userId: string
  interests: string[]
}) {
  return <LookedAtRows looked={await lookedFor(supabase, userId, interestsKey(interests))} />
}
