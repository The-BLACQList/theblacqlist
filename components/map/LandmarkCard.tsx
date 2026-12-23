import type { RefObject } from 'react'

import { directionsUrl } from '@/lib/listings/directions'
import { nearbyDistance, type NearbyListing } from '@/lib/map/landmarkCard'
import { LANDMARK_CITIES, LANDMARK_STORIES } from '@/lib/map/landmarkStories'
import type { Landmark } from '@/lib/map/landmarks'
import type { MapListing } from '@/lib/map/types'

interface Props {
  landmark: Landmark
  nearby: readonly NearbyListing[]
  onListing: (listing: MapListing) => void
  /** The name takes focus as the card opens, so a screen reader starts there. */
  headingRef?: RefObject<HTMLHeadingElement | null>
}

/**
 * What a landmark opens to (ticket 461, founder's pick "Story Card"): what the
 * place is, its story, the Black-owned businesses closest to it, directions,
 * and the page the story came from. The same card on a computer and a phone.
 */
export function LandmarkCard({ landmark, nearby, onListing, headingRef }: Props) {
  const { label, story, source } = LANDMARK_STORIES[landmark.id]
  const directions = directionsUrl(landmark)
  return (
    <>
      <p className="blacq-popup-tier">{label}</p>
      <h2 ref={headingRef} tabIndex={-1} className="blacq-popup-name blacq-landmark-name">
        {landmark.name}
      </h2>
      <p className="blacq-popup-meta">{LANDMARK_CITIES[landmark.city]}</p>
      <p className="blacq-landmark-story">{story}</p>
      {nearby.length > 0 && (
        <>
          <h3 className="blacq-landmark-heading">Black-Owned Nearby</h3>
          <ul className="blacq-landmark-nearby">
            {nearby.map(({ listing, miles }) => (
              <li key={listing.id}>
                <button type="button" onClick={() => onListing(listing)}>
                  <span>{listing.name}</span> <span>{nearbyDistance(miles)}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="blacq-popup-actions">
        {directions && (
          <a
            href={directions}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Directions to ${landmark.name}, opens in a new tab`}
            className="blacq-popup-primary"
          >
            Directions
          </a>
        )}
        <a
          href={source.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Source: ${source.name}, opens in a new tab`}
          className="blacq-landmark-source"
        >
          Source
        </a>
      </div>
    </>
  )
}
