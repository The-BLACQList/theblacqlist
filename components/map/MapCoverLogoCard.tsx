'use client'

import Image from 'next/image'
import Link from 'next/link'
import { Skeleton } from '@/components/ui/skeleton'
import { StatusBadge } from '@/components/ui/status-badge'
import { SaveIconButton } from '@/components/ui/save-icon-button'
import {
  CARD_EYEBROW,
  CARD_VIEW_PAGE,
  CoverLogoCard,
  type CardPicture,
} from '@/components/entities/CoverLogoCard'
import { isOpenNow } from '@/lib/listings/openStatus'
import { resolveRemoteImage } from '@/lib/listings/coverImage'
import { formatMiles } from '@/lib/map/distance'
import type { MapListing } from '@/lib/map/types'
import { cn } from '@/lib/utils'

interface Props {
  listing: MapListing
  selected: boolean
  hovered: boolean
  distance: number | null
  onSelect: (listing: MapListing) => void
  onHover: (id: string | null) => void
}

const STRIP_BOX = 'w-[268px] rounded-[14px] border border-[#E7E6EB] bg-white p-3'

/** Miles, then opening hours, else the place. "9:00 AM" never splits (C1). */
function factLine(listing: MapListing, distance: number | null): string {
  const open = listing.hours ? isOpenNow(listing.hours) : null
  const place = [listing.cityName, listing.state].filter(Boolean).join(', ')
  return [distance !== null ? formatMiles(distance) : null, open?.label ?? (place || null)]
    .filter(Boolean)
    .join(' · ')
    .replace(/(\d) (AM|PM)/g, '$1\u00a0$2')
}

/** The feed already drops the logo of a page with no owner. */
function logoOf(listing: MapListing): CardPicture | null {
  return resolveRemoteImage(listing.logoSrc)
}

/** The name as the card's button: it covers the card, so a tap anywhere picks the pin. */
function SelectButton({ listing, selected, onSelect, onHover, className }: Omit<Props, 'hovered' | 'distance'> & { className?: string }) {
  return (
    <button
      type="button"
      onClick={() => onSelect(listing)}
      onMouseEnter={() => onHover(listing.id)}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onHover(listing.id)}
      onBlur={() => onHover(null)}
      aria-pressed={selected}
      className={cn(
        "cursor-pointer text-left outline-none after:absolute after:inset-0 after:rounded-[inherit] after:content-[''] focus-visible:after:outline-2 focus-visible:after:-outline-offset-4 focus-visible:after:outline-amber",
        className
      )}
    >
      {listing.name}
    </button>
  )
}

function ViewPage({ listing, className }: { listing: MapListing; className?: string }) {
  return (
    <Link href={listing.href} aria-label={`View Page: ${listing.name}`} className={cn(CARD_VIEW_PAGE, className)}>
      View Page
    </Link>
  )
}

/** The list beside the map, and the phone's All Cards: Discover's card, whose body picks the pin. */
export function MapGridCard({ saved, ...props }: Props & { saved: boolean }) {
  const { listing, selected, hovered, distance } = props
  const facts = factLine(listing, distance)
  return (
    <CoverLogoCard
      listingId={listing.id}
      cover={resolveRemoteImage(listing.coverSrc)}
      logo={logoOf(listing)}
      coverFit="fixed"
      sizes="(min-width: 1024px) 440px, 100vw"
      className={cn(
        'transition-shadow duration-150',
        selected ? 'border-ground shadow-md ring-1 ring-ground' : hovered && 'border-ground'
      )}
      category={listing.category && <p className={CARD_EYEBROW}>{listing.category}</p>}
      name={
        <p className="mt-0.5 font-headline text-xl font-medium leading-tight text-ground wrap-anywhere">
          <SelectButton {...props} />
        </p>
      }
      facts={
        <>
          {facts && <p className="font-subhead text-sm text-charcoal">{facts}</p>}
          {listing.avgRating !== null && listing.reviewCount > 0 && (
            <p className="font-subhead text-sm text-charcoal">
              {listing.avgRating.toFixed(1)} stars, {listing.reviewCount} reviews
            </p>
          )}
        </>
      }
      tags={listing.trustTier !== 'unclaimed' && <StatusBadge tier={listing.trustTier} quiet />}
      save={<SaveIconButton listingId={listing.id} listingName={listing.name} initialIsSaved={saved} plain />}
      actions={<ViewPage listing={listing} />}
    />
  )
}

/** The phone sheet's strip: the logo, never the cover, so the map keeps its room. */
export function MapStripCard(props: Props) {
  const { listing, selected, hovered, distance } = props
  const logo = logoOf(listing)
  const facts = factLine(listing, distance)
  return (
    <article
      data-listing-id={listing.id}
      className={cn(
        STRIP_BOX,
        'relative snap-start transition-shadow duration-150',
        // Inset: the strip scrolls sideways, which would clip an outer ring.
        selected ? 'border-ground shadow-md ring-1 ring-inset ring-ground' : hovered && 'border-ground'
      )}
    >
      <div className="flex items-center gap-3">
        {logo && (
          <span className="relative block size-[52px] shrink-0 overflow-hidden rounded-[10px] border border-[#E7E6EB] bg-white">
            <Image src={logo.src} unoptimized={logo.unoptimized} alt="" fill sizes="52px" className="object-contain p-0.5" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          {/* A blank line keeps every card, and so the sheet, one height. */}
          <p className={cn(CARD_EYEBROW, 'truncate')}>{listing.category ?? '\u00a0'}</p>
          <p className="font-headline text-[17px] font-medium leading-snug text-ground">
            <SelectButton {...props} className="block w-full truncate" />
          </p>
          <p className="truncate font-subhead text-sm text-charcoal">{facts || '\u00a0'}</p>
        </div>
      </div>
      {selected && <ViewPage listing={listing} className="mt-2.5 w-full justify-center" />}
    </article>
  )
}

/** The card before its business arrives, with no grey box where a photo may not be. */
export function MapCardSkeleton({ variant }: { variant: 'grid' | 'strip' }) {
  const grid = variant === 'grid'
  return (
    <div aria-hidden="true" className={grid ? 'rounded-2xl border border-[#E7E6EB] bg-white p-4' : STRIP_BOX}>
      <Line className={CARD_EYEBROW} bar="w-2/5" />
      <Line
        className={cn('font-headline', grid ? 'mt-0.5 text-xl leading-tight' : 'text-[17px] leading-snug')}
        bar="w-3/4"
      />
      <Line className="text-sm" bar="w-1/2" />
      {grid && <Skeleton className="mt-3 h-11 w-[108px] rounded-full" />}
    </div>
  )
}

/** A bar inside an empty line of text, so the line is as tall as the words will be. */
function Line({ className, bar }: { className: string; bar: string }) {
  return (
    <div className={cn('relative', className)}>
      &nbsp;
      <Skeleton className={cn('absolute inset-y-[15%] left-0', bar)} />
    </div>
  )
}
