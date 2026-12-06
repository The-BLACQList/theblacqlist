import Link from 'next/link'

import type { DiscoverTab } from '@/lib/listings/kind'

const primaryClass =
  'inline-flex min-h-11 items-center rounded-full bg-brand-black px-5 font-subhead text-sm font-semibold text-white transition-colors hover:bg-charcoal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber'
const secondaryClass =
  'inline-flex min-h-11 items-center rounded-full border border-brand-black px-5 font-subhead text-sm font-semibold text-brand-black transition-colors hover:bg-brand-black hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber'

const COPY: Record<Exclude<DiscoverTab, 'businesses'>, { title: string; body: string }> = {
  creators: {
    title: 'No Creators Yet',
    body: 'Photographers, designers, artists, musicians, dancers, writers and online creators show here once their pages are approved.',
  },
  events: {
    title: 'No Events Yet',
    body: 'Markets, classes, shows and pop-ups show here once they are posted and approved. Past events drop off on their own.',
  },
}

/**
 * A Creators or Events tab with nothing in it at all (ticket 322), as opposed
 * to a search or a filter that matched nothing, which DiscoveryGrid answers.
 * Never a dead end: there is always a way back to Businesses.
 */
export function TabEmptyState({
  tab,
  basePath,
  showAddCreator = true,
}: {
  tab: Exclude<DiscoverTab, 'businesses'>
  basePath: string
  showAddCreator?: boolean
}) {
  const { title, body } = COPY[tab]
  return (
    <div className="rounded-xl bg-pale-lavender px-6 py-10 text-center md:px-8">
      <p className="font-headline text-xl text-brand-black">{title}</p>
      <p className="mx-auto mt-3 max-w-md font-body text-base leading-relaxed text-charcoal">{body}</p>
      <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
        <Link href={basePath} className={primaryClass}>
          Browse Businesses
        </Link>
        {tab === 'creators' && showAddCreator && (
          <Link href="/add-business?as=creator" className={secondaryClass}>
            Add Your Creator Page
          </Link>
        )}
      </div>
    </div>
  )
}
