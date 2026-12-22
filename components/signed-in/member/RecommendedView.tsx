import Link from 'next/link'

import { EmptyState } from '@/components/signed-in/kit/EmptyState'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'

import { PlaceRows, type MemberPlace } from './ActivityView'
import { BTN_PRIMARY, PAGE } from './look'
import { ThinNote } from './ThinNote'

/**
 * Ticket 419: Recommended for You on the List template. Shown only while
 * FEATURE_SIGNED_IN_REFRESH is on; the page keeps today's markup otherwise.
 *
 * Two empties, as today: nothing to go on yet (no saves, no interests), or
 * nothing new right now. Each is one card with one Primary (rule 39).
 */
export function RecommendedView({
  places,
  hasBasis,
  fromInterests,
  nearYou,
}: {
  places: MemberPlace[]
  /** The member has saves or picked interests to suggest from. */
  hasBasis: boolean
  fromInterests: boolean
  nearYou: boolean
}) {
  const sub = !hasBasis
    ? 'Places picked for you from what you save.'
    : fromInterests
      ? `Places picked from your interests and saves${nearYou ? ', near you first' : ''}.`
      : 'Places picked from what you save.'

  const header = <PageHeader eyebrow="My Account" title="Recommended for You" sub={sub} />
  const find = (
    <Link href="/discover" className={BTN_PRIMARY}>
      Find Places
    </Link>
  )

  if (!hasBasis || places.length === 0) {
    return (
      <div className={PAGE} data-testid="recommended-view">
        {header}
        {!hasBasis ? (
          <EmptyState
            title="No Picks Yet"
            body="Save places you love, and we suggest more like them here."
            actions={find}
          />
        ) : (
          <EmptyState
            title="No New Picks Right Now"
            body="Save places in other categories to widen what we suggest."
            actions={find}
          />
        )}
      </div>
    )
  }

  return (
    <div className={PAGE} data-testid="recommended-view">
      {header}
      <PlaceRows places={places} label="Places Picked for You" />
      {places.length === 1 && <ThinNote text="One pick so far." href="/discover" label="Find More Places" />}
    </div>
  )
}
