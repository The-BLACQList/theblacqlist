import { PageLoader } from '@/components/brand/PageLoader'
import { isFeatureEnabled } from '@/lib/env'

// Index only, on purpose. A loading boundary makes the route stream, and a
// streamed response has already sent 200, so a notFound() or redirect() in a
// [slug] page under it would become a soft 404. The (index) group keeps the
// slug pages outside this boundary.
//
// Ticket 215: with the Shop open, the skeleton is the home's own shape (the
// list card, the band and a row of grey cards), so nothing jumps when it lands.
export default function Loading() {
  if (!isFeatureEnabled('marketplaceOpen')) return <PageLoader />
  return (
    <div className="min-h-screen bg-cream" aria-busy="true" data-testid="shop-home-skeleton">
      <span className="sr-only" role="status">
        Loading the Shop
      </span>
      <div
        aria-hidden="true"
        className="mx-auto flex max-w-7xl animate-pulse flex-col gap-8 px-4 py-6 motion-reduce:animate-none md:gap-12 md:px-6 md:py-8 lg:px-8"
      >
        <div className="h-48 rounded-2xl bg-white ring-1 ring-charcoal/10" />
        <div className="h-56 rounded-2xl bg-brand-black/90" />
        {[0, 1].map((row) => (
          <div key={row} className="flex flex-col gap-4">
            <div className="h-7 w-64 max-w-full rounded bg-charcoal/10" />
            <div className="grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-4 lg:grid-cols-5 [&>*:nth-child(n+5)]:hidden lg:[&>*:nth-child(5)]:flex">
              {Array.from({ length: 5 }, (_, i) => (
                <div key={i} className="flex flex-col gap-2">
                  <div className="aspect-square rounded-2xl bg-charcoal/10" />
                  <div className="h-4 w-3/4 rounded bg-charcoal/10" />
                  <div className="h-3 w-1/2 rounded bg-charcoal/10" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
