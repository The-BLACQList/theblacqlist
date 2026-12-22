import { Suspense } from 'react'
import type { Route } from 'next'
import Link from 'next/link'
import { Bookmark, Globe, Heart, MapPin, Sparkles, type LucideIcon } from 'lucide-react'

import { TYPE } from '@/components/account/refresh/look'
import { RowScroller } from '@/components/discovery/rows/RowScroller'
import { CardDistanceProvider } from '@/components/entities/CardDistance'
import { CARD_VIEW_PAGE } from '@/components/entities/CoverLogoCard'
import { DiscoverCard } from '@/components/entities/DiscoverCard'
import { Container } from '@/components/layout/container'
import { Skeleton } from '@/components/ui/skeleton'
import { ALL_BUSINESSES_ID } from '@/lib/discover/place'
import { ROW_MAX, ROW_MIN, type DiscoverRow, type RowKind, type RowPlace, type RowReasonKind } from '@/lib/discover/rows'
import { loadListingsByIds } from '@/lib/listings/query'
import { focusHref } from '@/lib/listings/viewHref'
import { cn } from '@/lib/utils'
import type { DiscoveryEntity } from '@/types'

// Personalized Discover (ticket 443): the rows between the place line and All
// Businesses. Which rows, and why each place is in them, is lib/discover/rows.ts.
//
// Nothing here may move once it's on screen. So each kind of row has one card
// height, the same while it loads as after, and the heading is drawn with its
// real words from the start.

const HEADING_ICON: Record<RowKind, LucideIcon | null> = {
  forYou: null,
  moreLike: Bookmark,
  new: Sparkles,
  city: MapPin,
  creators: MapPin,
}

const REASON_ICON: Record<RowReasonKind, LucideIcon> = {
  interest: Heart,
  saved: Bookmark,
  new: Sparkles,
  online: Globe,
}

/** In rem, so the card grows with someone's text size. For You is taller by its reason. */
const cardHeight = (kind: RowKind) => (kind === 'forYou' ? 'h-[21.75rem]' : 'h-[18.5rem]')

/** The next card peeks in at every phone width. Four fit from xl, in RowScroller's grid. */
const CARD_WIDTH = 'w-[min(282px,calc(100vw-68px))] shrink-0 snap-start xl:w-auto'

const hasLine = (kind: RowKind) => kind !== 'city' && kind !== 'creators'

const rowClass = (desktopOnly: boolean) => cn('pt-3.5', desktopOnly && 'hidden lg:block')

function Reason({ reason }: { reason: NonNullable<RowPlace['reason']> }) {
  const Icon = REASON_ICON[reason.kind]
  return (
    <p className="flex gap-[7px] font-subhead text-sm font-semibold leading-5 text-ink" data-reason={reason.kind}>
      <Icon className="mt-0.5 size-4 shrink-0 text-amber" aria-hidden="true" />
      <span className="line-clamp-2 min-w-0 wrap-anywhere">{reason.text}</span>
    </p>
  )
}

function RowHeading({ row, id }: { row: DiscoverRow; id: string }) {
  const Icon = HEADING_ICON[row.kind]
  return (
    <div className="mb-3">
      <div className="flex items-start justify-between gap-4">
        <h2 id={id} className={cn(TYPE.h2, 'flex min-w-0 gap-2 py-2 md:py-1.5')}>
          {Icon && <Icon className="mt-1 size-5 shrink-0 text-amber md:mt-1.5" aria-hidden="true" />}
          {/* Cut off with an ellipsis on screen only: a screen reader still reads it all. */}
          <span className="line-clamp-2 min-w-0 wrap-anywhere">{row.heading}</span>
        </h2>
        {row.seeAllHref && (
          <Link
            href={row.seeAllHref as Route}
            aria-label={`See All: ${row.heading}`}
            className="inline-flex min-h-11 shrink-0 items-center rounded-sm font-subhead text-sm font-semibold text-amber underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ground"
          >
            See All
          </Link>
        )}
      </div>
      {row.line && <p className={cn(TYPE.meta, '-mt-1')}>{row.line}</p>}
    </div>
  )
}

function LoadingRowCards({ kind, count }: { kind: RowKind; count: number }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        '-mr-4 flex gap-3 overflow-hidden md:-mr-6 lg:-mr-8 xl:mr-0 xl:grid xl:gap-4',
        count === ROW_MIN ? 'xl:grid-cols-3' : 'xl:grid-cols-4'
      )}
    >
      {Array.from({ length: count }, (_, i) => (
        <div
          key={i}
          className={cn(CARD_WIDTH, cardHeight(kind), 'flex flex-col rounded-2xl border border-[#E7E6EB] bg-white p-4')}
        >
          <Skeleton className="h-3.5 w-2/5" />
          <Skeleton className="mt-2 h-[22px] w-4/5" />
          <Skeleton className="mt-2 h-3.5 w-1/3" />
          <Skeleton className="mt-6 h-3.5 w-full" />
          <Skeleton className="mt-2 h-3.5 w-4/5" />
          <Skeleton className="mt-auto h-11 w-[120px] rounded-full" />
        </div>
      ))}
    </div>
  )
}

/** What the list under the rows is: the tab they're on. */
export type ListName = 'All Businesses' | 'All Creators'

/** The line and space that end the rows, and the list's own heading. */
export function ListHeading({ name }: { name: ListName }) {
  return (
    <Container className="pt-6 lg:pt-8">
      <div className="border-t border-[#E7E6EB] pt-6 lg:pt-8">
        <h2
          id={name === 'All Businesses' ? ALL_BUSINESSES_ID : 'all-creators'}
          tabIndex={-1}
          className={cn(TYPE.h2, 'scroll-mt-4 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ground')}
        >
          {name}
        </h2>
      </div>
    </Container>
  )
}

/** What an account adds, once, after a visitor's rows (ticket 445). */
function SignUpLine() {
  return (
    <Container>
      <div
        data-sign-up-line
        className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-2xl border border-[#E7E6EB] bg-white px-4 py-3.5 lg:px-6 lg:py-5"
      >
        <p className={cn(TYPE.body, 'min-w-0 flex-1 basis-56')}>
          Save places, pick your interests, and this page starts to fit what you like.
        </p>
        <Link href={'/sign-up?next=/discover' as Route} className={CARD_VIEW_PAGE}>
          Sign Up
        </Link>
      </div>
    </Container>
  )
}

/** The rows a person will probably get, before we know. Every size here is the real row's. */
export function LoadingRows({
  kinds,
  signUp,
  list = 'All Businesses',
}: {
  kinds: readonly RowKind[]
  signUp: boolean
  list?: ListName
}) {
  if (kinds.length === 0) return null
  return (
    <>
      <Container>
        {kinds.map((kind, i) => (
          <div key={kind} aria-hidden="true" className={rowClass(i >= 2)}>
            <div className="mb-3">
              <div className="flex h-11 items-center">
                <Skeleton className="h-[22px] w-44" />
              </div>
              {hasLine(kind) && (
                <div className="-mt-1 flex h-5 items-center">
                  <Skeleton className="h-3.5 w-56" />
                </div>
              )}
            </div>
            <LoadingRowCards kind={kind} count={ROW_MAX} />
          </div>
        ))}
      </Container>
      {signUp && <SignUpLine />}
      <ListHeading name={list} />
    </>
  )
}

/** One row. If its places can't be read it goes, heading and all. */
async function RowBody({
  row,
  id,
  places,
  mapViewHref,
}: {
  row: DiscoverRow
  id: string
  places: Promise<Map<string, DiscoveryEntity>>
  mapViewHref: string
}) {
  const byId = await places
  const cards = row.places.flatMap(({ listingId, reason }) => {
    const entity = byId.get(listingId)
    return entity ? [{ entity, reason }] : []
  })
  if (cards.length < ROW_MIN) return null
  return (
    <section aria-labelledby={id} data-discover-row={row.kind} className={rowClass(row.desktopOnly)}>
      <RowHeading row={row} id={id} />
      <RowScroller heading={row.heading} columns={cards.length === ROW_MIN ? 3 : 4}>
        {cards.map(({ entity, reason }) => (
          <li key={entity.id} className={cn(CARD_WIDTH, cardHeight(row.kind))}>
            <DiscoverCard
              entity={entity}
              showDistance
              mapHref={entity.lat != null && entity.lng != null ? focusHref(mapViewHref, entity.id) : undefined}
              row={{ reason: reason && <Reason reason={reason} /> }}
            />
          </li>
        ))}
      </RowScroller>
    </section>
  )
}

/** The rows, once they're decided. The headings show at once and the cards follow. */
export function DiscoverRows({
  rows,
  mapViewHref,
  signUp,
  list = 'All Businesses',
}: {
  rows: readonly DiscoverRow[]
  mapViewHref: string
  /** For someone signed out: one line about what an account adds. */
  signUp: boolean
  list?: ListName
}) {
  if (rows.length === 0) return null
  const places = loadListingsByIds(rows.flatMap((r) => r.places.map((p) => p.listingId))).then(
    (found) => new Map(found.map((e) => [e.id, e])),
    () => new Map<string, DiscoveryEntity>()
  )
  return (
    <>
      <CardDistanceProvider origin={null}>
        <Container>
          {rows.map((row) => {
            const id = `discover-row-${row.kind}`
            return (
              <Suspense
                // A new city or a new save is a new row, so it loads in its own place.
                key={`${row.kind}:${row.heading}`}
                fallback={
                  <div className={rowClass(row.desktopOnly)}>
                    <RowHeading row={row} id={id} />
                    <LoadingRowCards kind={row.kind} count={row.places.length} />
                  </div>
                }
              >
                <RowBody row={row} id={id} places={places} mapViewHref={mapViewHref} />
              </Suspense>
            )
          })}
        </Container>
      </CardDistanceProvider>
      {signUp && <SignUpLine />}
      <ListHeading name={list} />
    </>
  )
}
