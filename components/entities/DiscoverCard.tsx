import type { ReactNode } from 'react'
import Link from 'next/link'
import type { Route } from 'next'
import { Calendar, Handshake } from 'lucide-react'

import { StatusBadge } from '@/components/ui/status-badge'
import { OwnershipBadge } from '@/components/ui/ownership-badge'
import { SaveIconButton } from '@/components/ui/save-icon-button'
import { SponsoredImpression, SponsoredLink } from '@/components/entities/SponsoredTracking'
import { CardDistance } from '@/components/entities/CardDistance'
import {
  CARD_EYEBROW,
  CARD_TAG,
  CARD_VIEW_PAGE,
  CoverLogoCard,
} from '@/components/entities/CoverLogoCard'
import { cn } from '@/lib/utils'
import type { DiscoveryEntity } from '@/types'
import { categoryFilterHref, levelFilterHref } from '@/lib/listings/url'
import { levelPill, LEVEL_META, isBusinessLevel } from '@/lib/listings/levels'
import { partnershipPill } from '@/lib/listings/partnerships'
import { resolveCoverImage, resolveRemoteImage } from '@/lib/listings/coverImage'
import { entityLogo } from '@/lib/listings/logo'
import {
  formatEventDate,
  getEntityHref,
  getLocationString,
  TYPE_PILL_LABELS,
} from '@/lib/listings/cardFacts'

interface Props {
  entity: DiscoveryEntity
  className?: string
  isPriority?: boolean
  /** Show "About N mi from you" (ticket 141). Needs a CardDistanceProvider above. */
  showDistance?: boolean
  /** The map opened on this card's pin (ticket 352). Shows "See on Map". */
  mapHref?: string
  /**
   * The short form for the rows above All Businesses (ticket 443): no cover,
   * no Featured or Sponsored mark, one line of tags, two of words. The row
   * sets the height. `reason` says why the place is here.
   */
  row?: { reason?: ReactNode }
}

const FACT = 'font-subhead text-sm text-charcoal'
const PROMO = 'inline-flex h-[26px] items-center rounded-full px-2.5 font-subhead text-[13px] font-semibold'

/**
 * Discover's card (ticket 436): the CoverLogoCard look with everything
 * EntityCard says. Home, Related and Cue's guides keep EntityCard.
 */
export function DiscoverCard({
  entity,
  className,
  isPriority = false,
  showDistance = false,
  mapHref,
  row,
}: Props) {
  const href = getEntityHref(entity)
  const cover = row
    ? null
    : resolveRemoteImage(resolveCoverImage(entity.cover_image_path, entity.entity_type, entity.id).src)
  const logo = entityLogo(entity)
  const categoryHref = categoryFilterHref(entity.category)
  // Grower, Maker or Supplier only. Local is the default and goes unsaid.
  const levelText = levelPill(entity.primary_level)
  const levelHref = levelFilterHref(entity.primary_level)
  const typePill = TYPE_PILL_LABELS[entity.entity_type]
  const partnersText = partnershipPill(entity.entity_type, entity.open_to_partnerships)
  const identity = entity.identity_chips?.[0]
  const eventDate =
    entity.entity_type === 'event' && entity.event_starts_at
      ? formatEventDate(entity.event_starts_at)
      : ''

  // Set only on cards the sponsored path spliced in (lib/listings/query.ts).
  const delivery = entity.sponsored_placement_id && !row
    ? {
        placementId: entity.sponsored_placement_id,
        listingId: entity.id,
        position: entity.sponsored_position,
      }
    : null

  const nameClass =
    'relative rounded-sm underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ground'

  return (
    <CoverLogoCard
      className={cn(cover && 'sm:row-span-2', className)}
      cover={cover}
      logo={logo}
      coverFit="stack"
      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, (max-width: 1280px) 33vw, 25vw"
      priority={isPriority}
      short={!!row}
      reason={row?.reason}
      badge={
        row ? null : entity.is_featured ? (
          <span className={cn(PROMO, 'bg-amber-gold text-brand-black')}>Featured</span>
        ) : entity.is_sponsored ? (
          <span className={cn(PROMO, 'bg-ink text-white')}>Sponsored</span>
        ) : null
      }
      category={
        categoryHref ? (
          <Link
            href={categoryHref as Route}
            aria-label={`More in ${entity.category.name}`}
            className={cn(
              CARD_EYEBROW,
              row && 'max-w-full',
              "relative inline-block rounded-sm underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ground after:absolute after:inset-x-0 after:-bottom-2.5 after:-top-4 after:content-['']"
            )}
          >
            {row ? <span className="block truncate">{entity.category.name}</span> : entity.category.name}
          </Link>
        ) : null
      }
      name={
        <h3
          className={cn(
            'mt-0.5 font-headline text-xl font-medium leading-tight text-ground wrap-anywhere',
            row && 'line-clamp-2'
          )}
        >
          {delivery ? (
            <SponsoredLink {...delivery} href={href} className={nameClass}>
              {entity.name}
            </SponsoredLink>
          ) : (
            <Link href={href as Route} className={nameClass}>
              {entity.name}
            </Link>
          )}
        </h3>
      }
      facts={
        <>
          <p className={cn(FACT, row && 'truncate')}>{getLocationString(entity, true)}</p>
          {showDistance && <CardDistance entity={entity} className={FACT} />}
          {eventDate && (
            <p className="flex items-center gap-1.5 font-subhead text-sm font-semibold text-amber">
              <Calendar className="size-4 shrink-0" aria-hidden="true" />
              {eventDate}
            </p>
          )}
        </>
      }
      // Trust (only when earned) → level → Ally (only when Ally) → type (events
      // only here; jobs have their own card) → partnerships → one identity tag.
      tags={
        row ? (
          <>
            {entity.trust_tier !== 'unclaimed' && <StatusBadge tier={entity.trust_tier} quiet />}
            <OwnershipBadge
              label={entity.ownership_label}
              entityType={entity.entity_type}
              className={cn(CARD_TAG, 'h-auto')}
            />
            {/* Words, not a link: one line can cut it off, and a link nobody can see still takes focus. */}
            {levelText && <span className={CARD_TAG}>{levelText}</span>}
          </>
        ) : (
        <>
          {entity.trust_tier !== 'unclaimed' && <StatusBadge tier={entity.trust_tier} quiet />}
          {levelText && levelHref && isBusinessLevel(entity.primary_level) && (
            <Link
              href={levelHref as Route}
              aria-label={`More ${LEVEL_META[entity.primary_level].emptyNoun}`}
              className={cn(
                CARD_TAG,
                "relative hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ground after:absolute after:-inset-y-[9px] after:inset-x-0 after:content-['']"
              )}
            >
              {levelText}
            </Link>
          )}
          <OwnershipBadge
            label={entity.ownership_label}
            entityType={entity.entity_type}
            className={cn(CARD_TAG, 'h-auto')}
          />
          {typePill && <span className={CARD_TAG}>{typePill}</span>}
          {partnersText && (
            <span className={CARD_TAG}>
              <Handshake className="size-3.5 shrink-0 text-amber" aria-hidden="true" />
              {partnersText}
            </span>
          )}
          {identity && <span className={CARD_TAG}>{identity}</span>}
        </>
        )
      }
      description={entity.description}
      save={
        <SaveIconButton
          listingId={entity.id}
          listingName={entity.name}
          initialIsSaved={entity.isSaved ?? false}
          plain
          tourTarget={!row}
        />
      }
      actions={
        <>
          {delivery ? (
            <SponsoredLink {...delivery} href={href} className={CARD_VIEW_PAGE}>
              View Page
            </SponsoredLink>
          ) : (
            <Link href={href as Route} className={CARD_VIEW_PAGE}>
              View Page
            </Link>
          )}
          {mapHref && (
            <Link
              href={mapHref as Route}
              data-see-on-map=""
              aria-label={`See on Map: ${entity.name}`}
              className="inline-flex min-h-11 items-center whitespace-nowrap rounded-sm font-subhead text-sm font-semibold text-amber underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ground"
            >
              See on Map
            </Link>
          )}
        </>
      }
    >
      {delivery && <SponsoredImpression {...delivery} />}
    </CoverLogoCard>
  )
}
