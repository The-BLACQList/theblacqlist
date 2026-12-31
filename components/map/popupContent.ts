import { shownOwnershipLabel } from '@/lib/constants/listing'
import { directionsUrl } from '@/lib/listings/directions'
import { isOpenNow } from '@/lib/listings/openStatus'
import { QUIET_PILL, quietPillClass, type MarkedTier } from '@/lib/listings/quietPill'
import { TIER_LABEL, type MapListing } from '@/lib/map/types'

const DIRECTIONS_ICON =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="3 11 22 2 13 21 11 13 3 11"/></svg>'

// The same lucide drawings StatusBadge uses, as constant markup.
const TIER_ICON: Record<MarkedTier, string> = {
  claimed: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  verified:
    '<path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z"/><path d="m9 12 2 2 4-4"/>',
  certified:
    '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/>',
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string) {
  const node = document.createElement(tag)
  node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

/** One Quiet Pill (ticket 435), drawn as StatusBadge draws it. */
function quietPill(tier: MarkedTier): HTMLElement {
  const pill = el('span', quietPillClass(tier))
  pill.dataset.trustTier = tier
  // Constant markup, no listing data.
  pill.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="shrink-0 ${QUIET_PILL[tier].icon}" aria-hidden="true">${TIER_ICON[tier]}</svg>`
  pill.append(QUIET_PILL[tier].label)
  return pill
}

/**
 * The preview card beside the selected pin. Built with DOM APIs and textContent
 * so listing text never reaches innerHTML.
 */
export function buildPopupContent(listing: MapListing, refresh = false): HTMLElement {
  const open = listing.hours ? isOpenNow(listing.hours) : null
  // Black-owned is the default and goes unsaid (2026-10-16).
  const ownership = shownOwnershipLabel(listing.ownershipLabel)
  const rating =
    listing.avgRating !== null && listing.reviewCount > 0
      ? `${listing.avgRating.toFixed(1)} stars, ${listing.reviewCount} reviews`
      : null

  const root = el('div', 'blacq-popup')
  // With the refresh on, the level is a pill under the facts and this line is
  // only for Ally or Black Institution. A page with no owner says nothing (ticket 435).
  const topLine = refresh
    ? ownership
    : [ownership, TIER_LABEL[listing.trustTier]].filter(Boolean).join(' · ')
  if (topLine) root.appendChild(el('p', 'blacq-popup-tier', topLine))
  root.appendChild(el('h2', 'blacq-popup-name', listing.name))
  root.appendChild(
    el('p', 'blacq-popup-meta', [listing.category, open?.label, rating].filter(Boolean).join(' · '))
  )

  if (refresh && listing.trustTier !== 'unclaimed') {
    const mark = el('p', 'blacq-popup-mark')
    mark.append(quietPill(listing.trustTier))
    root.appendChild(mark)
  }

  const actions = el('div', 'blacq-popup-actions')
  const view = el('a', 'blacq-popup-primary', refresh ? 'View Page' : 'View page')
  view.href = listing.href
  actions.append(view)
  // Name and address, so Google shows the place instead of coordinates.
  const directionsHref = directionsUrl({
    name: listing.name,
    street: listing.street,
    city: listing.cityName,
    state: listing.state,
    zip: listing.zip,
    lat: listing.lat,
    lng: listing.lng,
  })
  if (directionsHref) {
    const directions = el('a', 'blacq-popup-secondary')
    directions.href = directionsHref
    directions.target = '_blank'
    directions.rel = 'noopener noreferrer'
    directions.setAttribute('aria-label', `Directions to ${listing.name}, opens in a new tab`)
    directions.innerHTML = DIRECTIONS_ICON // constant markup, no listing data
    actions.append(directions)
  }
  root.appendChild(actions)
  return root
}
