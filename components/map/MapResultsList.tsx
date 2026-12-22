'use client'

import Link from 'next/link'
import { widerRadius } from '@/lib/listings/location-params'
import { distanceMiles } from '@/lib/map/distance'
import { MapListingCard, MapListingCardSkeleton } from '@/components/map/MapListingCard'
import { MapCardSkeleton } from '@/components/map/MapCoverLogoCard'
import { SavedToast } from '@/components/ui/saved-toast'
import { useMapSaves } from '@/lib/saves/useMapSaves'
import type { MapResultsProps } from '@/lib/map/types'
import { cn } from '@/lib/utils'

interface Props extends MapResultsProps {
  variant: 'grid' | 'strip'
  className?: string
}

/**
 * The four states of the result list in one place: loading skeletons, a load
 * failure with a way out, an empty view, and the cards. Used by the desktop
 * panel (grid) and the phone sheet (strip).
 */
export function MapResultsList({
  listings,
  hoverId,
  loading,
  loadError,
  selectedId,
  onHover,
  onSelect,
  near,
  onRadius,
  discoverHref = '/discover',
  variant,
  className,
  refresh = false,
}: Props) {
  const { saved, justSaved, closeJustSaved } = useMapSaves(refresh, refresh && variant === 'grid')
  const wider = near ? widerRadius(near.radiusMiles) : null
  const message = loadError ? (
    <div className="p-4 text-center">
      <p className="text-sm text-charcoal">Couldn&apos;t load the map listings.</p>
      <Link
        href={discoverHref}
        className={`inline-flex min-h-11 items-center text-sm ${refresh ? 'font-semibold' : 'font-bold'} text-amber underline underline-offset-2`}
      >
        Browse on Discover Instead
      </Link>
    </div>
  ) : listings.length === 0 && !loading && near ? (
    <div className="p-4 text-center">
      <p className="text-sm text-charcoal">Nothing within {near.radiusMiles} miles in this view.</p>
      {wider && (
        <button
          type="button"
          onClick={() => onRadius(wider)}
          className={`mt-1 inline-flex min-h-11 items-center text-sm ${refresh ? 'font-semibold' : 'font-bold'} text-amber underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber`}
        >
          Show {wider} Miles
        </button>
      )}
    </div>
  ) : listings.length === 0 && !loading ? (
    <p className="p-4 text-center text-sm text-charcoal">
      No businesses in this view. Zoom out, clear a filter, or switch city.
    </p>
  ) : null

  // The strip's message is as tall as a card, so the phone sheet holds its height
  // (ticket 272). On a short screen the card is a row (ticket 285).
  if (message)
    return (
      <div
        className={cn(
          variant === 'strip' &&
            (refresh
              ? 'grid min-h-[86px] place-items-center'
              : 'grid min-h-[271px] place-items-center map-short:min-h-[92px]'),
          className
        )}
      >
        {message}
      </div>
    )

  const list = (
    <ul
      aria-label="Businesses in view"
      aria-busy={loading}
      className={cn(
        'm-0 list-none p-0',
        variant === 'grid' ? (refresh ? 'grid grid-cols-1 gap-3' : 'grid grid-cols-2 gap-3') : 'flex snap-x snap-mandatory gap-3 overflow-x-auto',
        className
      )}
    >
      {loading
        ? Array.from({ length: variant === 'grid' ? 6 : 3 }).map((_, i) => (
            <li key={i} className={variant === 'strip' ? 'shrink-0' : undefined}>
              {refresh ? <MapCardSkeleton variant={variant} /> : <MapListingCardSkeleton variant={variant} />}
            </li>
          ))
        : listings.map((listing) => (
            <li key={listing.id} className={variant === 'strip' ? 'shrink-0' : undefined}>
              <MapListingCard
                listing={listing}
                selected={listing.id === selectedId}
                hovered={listing.id === hoverId}
                variant={variant}
                distance={near ? distanceMiles(near, listing) : null}
                onSelect={onSelect}
                onHover={onHover}
                refresh={refresh}
                saved={saved.has(listing.id)}
              />
            </li>
          ))}
    </ul>
  )
  return justSaved ? (
    <>
      {list}
      <SavedToast onClose={closeJustSaved} />
    </>
  ) : (
    list
  )
}
