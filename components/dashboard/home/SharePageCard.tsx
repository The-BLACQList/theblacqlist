import { Share2 } from 'lucide-react'

import { OwnerShareButton } from '@/components/dashboard/OwnerShareButton'
import { closeShareCardAction } from '@/lib/actions/dashboard/closeShareCard'
import { ownerCardUrl } from '@/lib/dashboard/shareCard'
import { BTN_PRIMARY, BTN_SECONDARY } from '@/components/signed-in/member/look'

// Ticket 359: where Finish Your Page was, once the page is complete and live.
// It stays until the owner shares from the dashboard or taps Not Now; Share
// Your Page stays in Quick Actions after that.
export function SharePageCard({
  listingId,
  listingName,
  listingSlug,
  publicPath,
  categoryName,
  cityName,
  fresh = false,
}: {
  listingId: string
  listingName: string
  listingSlug: string
  publicPath: string
  categoryName: string | null
  cityName: string | null
  /** Ticket 422: the kit look, only while FEATURE_SIGNED_IN_REFRESH is on. */
  fresh?: boolean
}) {
  return (
    <section
      aria-labelledby="share-page-heading"
      data-testid="home-share-page"
      className={
        fresh
          ? 'flex flex-col gap-5 rounded-2xl border border-[#E7E6EB] bg-white p-5 sm:flex-row sm:items-center md:p-6'
          : 'flex flex-col gap-5 rounded-2xl border border-charcoal/10 bg-white px-5 py-5 sm:flex-row sm:items-center'
      }
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- an API image, not an optimisable asset */}
      <img
        src={ownerCardUrl(listingSlug, 'feed')}
        alt={`Your post image for ${listingName}`}
        width={108}
        height={135}
        className={
          fresh
            ? 'aspect-[4/5] w-[108px] shrink-0 self-center rounded-xl border border-[#E7E6EB] bg-[#ECEBEF] object-cover'
            : 'aspect-[4/5] w-[108px] shrink-0 self-center rounded-lg bg-brand-black object-cover shadow-md'
        }
      />
      <div className="min-w-0 flex-1">
        <h2
          id="share-page-heading"
          className={
            fresh
              ? 'font-headline text-[20px] font-medium leading-[1.25] text-ink'
              : 'font-headline text-lg text-brand-black'
          }
        >
          Your Page Is Ready
        </h2>
        <p className={fresh ? 'mt-1 font-body text-base text-charcoal' : 'mt-1 font-body text-sm text-charcoal'}>
          Let your people know where to find you. Share a post that says &ldquo;Check out my
          business on The BLACQList&rdquo;.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <OwnerShareButton
            listingId={listingId}
            listingName={listingName}
            listingSlug={listingSlug}
            publicPath={publicPath}
            categoryName={categoryName}
            cityName={cityName}
            testId="home-share-page-open"
            className={
              fresh
                ? BTN_PRIMARY
                : 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-brand-black px-5 font-subhead text-sm font-semibold text-white transition-colors hover:bg-charcoal'
            }
          >
            <Share2 className="size-4" aria-hidden="true" /> Share Your Page
          </OwnerShareButton>
          <form action={closeShareCardAction}>
            <input type="hidden" name="listing_id" value={listingId} />
            <button
              type="submit"
              data-testid="home-share-page-close"
              className={
                fresh
                  ? BTN_SECONDARY
                  : 'inline-flex min-h-[44px] items-center px-2 font-subhead text-sm font-semibold text-charcoal-soft hover:text-brand-black'
              }
            >
              Not Now
            </button>
          </form>
        </div>
      </div>
    </section>
  )
}
