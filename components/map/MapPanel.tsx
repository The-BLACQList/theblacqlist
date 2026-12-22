'use client'

import { useEffect, useRef } from 'react'
import { MapCountLines } from '@/components/map/MapCountLines'
import { MapResultsList } from '@/components/map/MapResultsList'
import { OffMapLine } from '@/components/map/OffMapLine'
import { CITY_CHOICES } from '@/components/map/mapStyle'
import { onMapHeading } from '@/lib/map/mapCounts'
import type { MapResultsProps, MapViewProps } from '@/lib/map/types'

interface Props extends MapViewProps, MapResultsProps {
  reduceMotion: boolean
}

/**
 * Desktop docked panel, under the map's top bar (ticket 348): the search,
 * tabs and filters are Discover's, in the bar above, so the panel holds only
 * what is the map's own. The count in view, the city the camera shows, Cue's
 * picks when they are showing, then the photo-card grid. This list is the
 * keyboard-first path to every business; the canvas is an enhancement, never
 * the only way in.
 */
export function MapPanel(props: Props) {
  const { citySlug, onCity, showingCue, onShowAll, near } = props
  const { reduceMotion, selectedId, loading, loadError, inViewCount, offMap, discoverHref, refresh = false } = props
  const scrollRef = useRef<HTMLDivElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)

  // A pin click selects a card that may be off-screen in the panel: bring it in.
  useEffect(() => {
    if (!selectedId) return
    const card = scrollRef.current?.querySelector(`[data-listing-id="${CSS.escape(selectedId)}"]`)
    card?.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' })
  }, [selectedId, reduceMotion])

  // Ticket 438: one column beside the map, headed by what is on the map. The
  // city and the filters are in the top row.
  if (refresh) {
    const { counts = null, tab = null, onBack = null } = props
    const settled = !loading && !loadError
    const total = near ? inViewCount : (counts?.onMap ?? inViewCount)
    return (
      <section
        aria-label="Businesses on the map"
        className="flex w-[400px] shrink-0 flex-col border-r border-hairline bg-off-white"
      >
        <div className="flex flex-col gap-1 px-4 pb-3 pt-4">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <h2 ref={headingRef} tabIndex={-1} data-map-list-heading="" className="font-headline text-[20px] font-medium leading-7 text-ink outline-none">
              {!settled ? 'On the Map' : near ? `${total} Within ${near.radiusMiles} mi` : onMapHeading(total, tab)}
            </h2>
            {settled && (
              <p aria-live="polite" className="text-[13px] text-charcoal">
                {inViewCount < total && `${inViewCount.toLocaleString('en-US')} in View · `}
                {near ? 'Nearest First' : 'Claimed First'}
              </p>
            )}
          </div>
          {near && <p className="text-[13px] text-charcoal">Only businesses with a map pin show here.</p>}
          {showingCue && <CuePicksLine onShowAll={onShowAll} refresh />}
          {settled && (
            <MapCountLines
              counts={counts}
              href={discoverHref ?? '/discover'}
              onBack={onBack && (() => { onBack(); headingRef.current?.focus({ preventScroll: true }) })}
            />
          )}
        </div>
        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 pb-6">
          <MapResultsList {...props} variant="grid" />
        </div>
      </section>
    )
  }

  return (
    <section
      aria-label="Businesses on the map"
      className="flex w-[480px] shrink-0 flex-col border-r border-hairline bg-off-white"
    >
      <div className="flex flex-col gap-1 px-6 pb-3 pt-4">
        <div className="flex items-center justify-between gap-3">
          {!loadError ? (
            <p aria-live="polite" className="text-[13px] text-charcoal">
              <span className="font-headline text-[17px] text-ink">
                {loading ? 'Businesses' : near ? `${inViewCount} within ${near.radiusMiles} mi` : `${inViewCount} in view`}
              </span>
              {near ? ' · nearest first' : ' · trusted first'}
            </p>
          ) : (
            <span />
          )}
          <MapCitySelect citySlug={citySlug} onCity={onCity} refresh={refresh} />
        </div>
        {near && <p className="text-[12.5px] text-charcoal">Only businesses with a map pin show here.</p>}
        {showingCue && <CuePicksLine onShowAll={onShowAll} refresh={refresh} />}
        {offMap && !loading && !loadError && <OffMapLine offMap={offMap} href={discoverHref ?? '/discover'} refresh={refresh} />}
      </div>
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">
        <MapResultsList {...props} variant="grid" />
      </div>
    </section>
  )
}

/**
 * Where the camera is: one of the framed cities or the whole country. Like
 * zoom it moves the map and narrows nothing; panning out still shows the
 * neighbours.
 */
function MapCitySelect({
  citySlug,
  onCity,
  refresh,
}: Pick<MapViewProps, 'citySlug' | 'onCity'> & { refresh: boolean }) {
  const known = CITY_CHOICES.some((c) => c.slug === citySlug)
  return (
    <div className="shrink-0">
      <label htmlFor="map-city-select" className="sr-only">
        Show on the map
      </label>
      <select
        id="map-city-select"
        value={known ? citySlug : ''}
        onChange={(e) => e.target.value && onCity(e.target.value)}
        className={`${refresh ? 'min-h-11' : 'min-h-9'} max-w-[180px] rounded-full border border-charcoal/20 bg-white px-3 font-subhead text-sm font-semibold text-brand-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber`}
      >
        {!known && <option value="">This City</option>}
        {CITY_CHOICES.map(({ slug, label }) => (
          <option key={slug} value={slug}>
            {label}
          </option>
        ))}
      </select>
    </div>
  )
}

/**
 * Cue's picks are showing (`cue=` in the address): the same words as
 * Discover's list, so both views say it one way. Show All brings the search
 * back.
 */
export function CuePicksLine({
  onShowAll,
  className,
  refresh = false,
}: {
  onShowAll: () => void
  className?: string
  refresh?: boolean
}) {
  return (
    <div className={className ?? 'flex flex-wrap items-center gap-x-2 gap-y-1'}>
      <p className="font-subhead text-sm font-semibold text-brand-black">Cue’s Picks</p>
      <span aria-hidden="true" className="text-sm text-charcoal">
        ·
      </span>
      <button
        type="button"
        onClick={onShowAll}
        className={`-my-3 inline-flex min-h-11 items-center font-subhead text-sm font-semibold text-amber underline-offset-2 ${refresh ? 'underline' : 'hover:underline'} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber`}
      >
        Show All
      </button>
    </div>
  )
}
