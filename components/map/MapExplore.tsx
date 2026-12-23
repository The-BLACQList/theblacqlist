'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { LocateFixed } from 'lucide-react'
import * as maplibregl from 'maplibre-gl'
import type { Map as MlMap, MapGeoJSONFeature, MapLayerMouseEvent } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { ALL_CITIES, buildMapStyle, CITY_VIEWS, US_BOUNDS } from '@/components/map/mapStyle'
import { tileTemplate } from '@/lib/map/tileUrls'
import { mapGlyphUrl } from '@/lib/map/mapFonts'
import {
  addLandmarkLayers,
  addListingLayers,
  addRoadShield,
  DOT_LAYERS,
  LANDMARK_LAYER,
  pickAt,
  readLooseIds,
  setSquareIds,
} from '@/components/map/mapLayers'
import { LANDMARKS, toLandmarkGeoJSON, type LandmarkId } from '@/lib/map/landmarks'
import { nearbyListings } from '@/lib/map/landmarkCard'
import { MapDrawer } from '@/components/map/MapDrawer'
import { MapTopBar, mapFacets } from '@/components/map/MapTopBar'
import { MapControls, MapPhoneControls } from '@/components/map/MapControls'
import { MapGroups } from '@/components/map/MapGroups'
import { MapLandmarks } from '@/components/map/MapLandmarks'
import { MapLandmarkStory } from '@/components/map/MapLandmarkStory'
import { MapLegend, type LegendMarks } from '@/components/map/MapLegend'
import type { PinSpec } from '@/components/map/photoPin'
import { useIsDesktop } from '@/components/map/useIsDesktop'
import { useMapListings } from '@/components/map/useMapListings'
import { usePinMarkers } from '@/components/map/usePinMarkers'
import { useSelectionPopup } from '@/components/map/useSelectionPopup'
import { useDotName } from '@/components/map/useDotName'
import { FacetNavContext, useFacetParams } from '@/components/discovery/useFacetParams'
import { useLocate } from '@/components/discovery/useLocate'
import { useMapSearch } from '@/components/map/useMapSearch'
import {
  cuePicksHref,
  filterEntries,
  fromSearchPage,
  mapCityFromQuery,
  mapFacetsQuery,
  mapFiltersFromQuery,
  mapOpensOnCity,
  mapSearchQuery,
  typedQueryHref,
} from '@/lib/map/urlFilters'
import { radiusBounds } from '@/lib/map/distance'
import { filterListings, sortByDistance } from '@/lib/map/filterListings'
import { pickTiles, rankListings } from '@/lib/map/rankListings'
import type { MapFilters, MapListing, MapPlace, NearMe } from '@/lib/map/types'
import { phonePadding } from '@/components/map/phonePadding'
import { useFollowSelection } from '@/components/map/useFollowSelection'
import { useNearMeOverlay } from '@/components/map/useNearMeOverlay'
import { getAssistantState, useAssistant } from '@/lib/assistant/store'
import { setCueOnMap } from '@/lib/assistant/mapBridge'
import { cueMapPicks } from '@/lib/map/cuePicks'
import { listHref } from '@/lib/listings/viewHref'
import { offMapCount } from '@/lib/map/offMap'
import { offMapIn, type MapCounts } from '@/lib/map/mapCounts'
import { parseDiscoverTab } from '@/lib/listings/kind'
import { CUE_PICKS_KEY } from '@/lib/listings/cuePicksParam'
import { cn } from '@/lib/utils'
import { ViewPill } from '@/components/discovery/ViewPill'
import { cameBack, cameraAddress, readCamera, saveCamera } from '@/lib/map/cameraMemory'

/** The pause after the last key before typed words become the address's search. */
const TYPE_PAUSE_MS = 300

export type { MapListing }


/**
 * The map explorer. Desktop: a docked panel beside the map. Phone: the map
 * fills the screen under a floating search bar, with a bottom sheet of cards.
 *
 * Calm Map rules (ticket 244, founder's pick 2026-11-21), the same at every
 * zoom: a business is drawn once, as one mark, and each shape means one thing.
 * - Groups: circles with a count, the only number on the map. At country
 *   view the groups carry the whole map (founder 2026-11-21: no city plates).
 * - A square for each claimed page standing on its own (logo on Starter and up,
 *   plain ink on Free; picked trusted-first, never by plan), a dot for the rest.
 * - No rank numbers; a card and its square or dot light up together on hover.
 * The panel and sheet lists are the parallel accessible path to every business.
 */
/**
 * Room around the lower 48, so the Gulf cities sit above the phone's sheet. On a
 * phone it is measured: the bar and the sheet change with the window (ticket 285).
 */
function usPadding(box: HTMLElement | null) {
  return window.matchMedia('(min-width: 1024px)').matches ? 40 : phonePadding(box)
}

/** One of the 13 framed cities, or undefined (an own-key check: `constructor` is a slug too). */
function cityView(slug: string) {
  return Object.hasOwn(CITY_VIEWS, slug) ? CITY_VIEWS[slug] : undefined
}

/**
 * Filter changes on the map are history steps without a page load (ticket
 * 347): Next keeps `useSearchParams` in step, the map canvas stays, and Back
 * walks through them.
 */
function pushHistory(href: string) {
  window.history.pushState(null, '', href)
}

/**
 * A Quick Bar, All Filters, chip or tab change (ticket 348): a history step,
 * and like any change to the search it lets Cue's picks go.
 */
function pushFilters(href: string) {
  const url = new URL(href, window.location.origin)
  url.searchParams.delete(CUE_PICKS_KEY)
  pushHistory(url.pathname + url.search)
}

/** Keeps the camera beside the address it shows (ticket 352). */
function rememberCamera(m: MlMap) {
  const { lng, lat } = m.getCenter()
  saveCamera({
    address: cameraAddress(window.location.pathname, window.location.search),
    center: [lng, lat],
    zoom: m.getZoom(),
  })
}

/** A person's city, for where the map opens (ticket 446). Its own middle, never where they are. */
export interface MapOpening {
  slug: string
  center: [number, number]
}

/** How close a city we haven't framed opens. */
const OPENING_ZOOM = 11

export function MapExplore({ refresh = false, openOn = null }: { refresh?: boolean; openOn?: MapOpening | null }) {
  return (
    <FacetNavContext.Provider value={pushFilters}>
      <MapExplorer refresh={refresh} openOn={openOn} />
    </FacetNavContext.Provider>
  )
}

function MapExplorer({ refresh, openOn }: { refresh: boolean; openOn: MapOpening | null }) {
  const containerRef = useRef<HTMLDivElement>(null)
  /** The map box with the phone bar and sheet over it (useFollowSelection). */
  const mapBoxRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MlMap | null>(null)
  const [map, setMap] = useState<MlMap | null>(null)
  const [mapReady, setMapReady] = useState(false)
  const [tilesStalled, setTilesStalled] = useState(false)
  const [viewNonce, setViewNonce] = useState(0)
  const { listings, loading, loadError } = useMapListings()
  const isDesktop = useIsDesktop()

  // The address is the search (ticket 347): the same keys as Discover, so the
  // List and Map views show one search. The map opens on the whole country
  // unless the address names a city; the city moves the camera only.
  const searchParams = useSearchParams()
  const { setParam, setParams } = useFacetParams()
  const { state: locateState, locate } = useLocate()
  const address = searchParams.toString()
  const citySlug = mapCityFromQuery(searchParams, ALL_CITIES)
  const fromAddress = useMemo(() => mapFiltersFromQuery(new URLSearchParams(address)), [address])
  const searchQuery = useMemo(() => mapSearchQuery(new URLSearchParams(address)), [address])
  const search = useMapSearch(searchQuery)
  // A bare map, or a tab alone, asks only for the Quick Bar's facets (ticket
  // 348): the pins stay the map's own. A map from /search has no Quick Bar.
  const facetsQuery = useMemo(() => {
    const query = new URLSearchParams(address)
    return mapSearchQuery(query) === null && !fromSearchPage(query) ? mapFacetsQuery(query) : null
  }, [address])
  const bare = useMapSearch(facetsQuery)
  const facets = mapFacets(searchQuery === null ? bare.answer : search.answer)
  // The words in the box (filter as you type, founder 2026-12-10). The pins
  // follow each key; after a pause the words become the address's search, and
  // they follow the address back (Back, Clear All). A trailing space is kept.
  const [draft, setDraft] = useState(fromAddress.query)
  const [draftFor, setDraftFor] = useState(fromAddress.query)
  if (draftFor !== fromAddress.query) {
    setDraftFor(fromAddress.query)
    if (draft.trim() !== fromAddress.query) setDraft(fromAddress.query)
  }
  const typeTimer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(typeTimer.current), [])
  // The words the box last wrote. Until the server answers them, the pins keep
  // the typed match rather than the answer to the words before.
  const [typedWords, setTypedWords] = useState<string | null>(null)
  // Hover only rings a pin; selection is what opens the card. Kept separate so a
  // second pin click moves the card instead of closing the one it just opened.
  const [hoverId, setHoverId] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // The landmark whose story is open (ticket 461). One card at a time: choosing
  // a business, or nothing, closes it, and opening it closes the business's.
  const [landmarkId, setLandmarkId] = useState<LandmarkId | null>(null)
  const select = useCallback((id: string | null) => {
    setSelectedId(id)
    setLandmarkId(null)
  }, [])
  const openLandmark = useCallback((id: LandmarkId) => {
    setSelectedId(null)
    setLandmarkId(id)
  }, [])
  // What the map drew at its last idle: businesses standing on their own (not
  // in a group), and which marks are on screen, for the squares and legend.
  const [drawn, setDrawn] = useState<{ zoom: number; loose: Set<string>; groups: boolean; landmarks: boolean }>(
    () => ({ zoom: 0, loose: new Set(), groups: false, landmarks: false })
  )
  // The place the search words name, after Enter (ticket 142). Each lookup gets
  // a number, so a slow answer for old words never shows under new ones.
  const [placeHit, setPlaceHit] = useState<MapPlace | null>(null)
  const placeRequest = useRef(0)
  // Cue's answers (ticket 335). The map acts on a new answer only: the last
  // turn when the page opened is from before, maybe from another page.
  const { turns: cueTurns } = useAssistant()
  const cueTurn = cueTurns.at(-1) ?? null
  const [cueSeen, setCueSeen] = useState(() => getAssistantState().turns.at(-1)?.id ?? null)
  // Cue's picks live in the address (`cue=`, ticket 347), so they carry to
  // the list and Back or Show All returns to the search. Any change to the
  // search (a filter, the words, a tab) lets them go.
  const cueIds = fromAddress.cueIds
  const cueKey = cueIds?.join('.') ?? ''
  // A new answer with businesses on the map, for the effect that writes it.
  const [cueAnswer, setCueAnswer] = useState<{ turnId: string; ids: string[] } | null>(null)

  const reduceMotion = useMemo(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    []
  )

  // While the box is ahead of the server (typing, or the typed words' answer
  // still out), the pins match the words on the device, as the map always has.
  const typing = draft.trim() !== fromAddress.query
  const matchTyped = typing || (search.pending && typedWords === fromAddress.query)
  const filters = useMemo<MapFilters>(
    () =>
      matchTyped
        ? { ...fromAddress, query: draft.trim(), searchIds: null, cueIds: typing ? null : cueIds }
        : { ...fromAddress, searchIds: search.ids },
    [matchTyped, typing, draft, fromAddress, search.ids, cueIds]
  )
  // Cue's picks stand alone: no radius ring or distance order over them.
  const showingCue = filters.cueIds !== null
  const near = showingCue ? null : filters.near
  // Before the first answer the pins wait, rather than flash a rougher match.
  const searching = !matchTyped && search.pending && search.ids === null
  const filtered = useMemo(
    () => (searching ? [] : filterListings(listings, filters)),
    [searching, listings, filters]
  )
  // moveend and zoomend bump viewNonce, which re-reads the viewport bounds.
  const visible = useMemo(() => {
    // No bounds yet. Once the imagery has stalled the notice says the list is live,
    // so it lists the chosen city instead.
    if (!mapReady || !map) {
      if (!tilesStalled) return []
      return citySlug === ALL_CITIES ? filtered : filtered.filter((l) => l.citySlug === citySlug)
    }
    const bounds = map.getBounds()
    return filtered.filter((l) => bounds.contains([l.lng, l.lat]))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtered, map, mapReady, tilesStalled, citySlug, viewNonce])
  // The list is capped (LIST_LIMIT); the count above it is not, so the whole
  // country reads as every business, not the first 60.
  const inView = useMemo(
    // Near me answers "what is closest", so distance wins over trust order.
    () => (near ? sortByDistance(visible, near) : rankListings(visible)),
    [visible, near]
  )

  // Squares are picked trusted-first from everything in view (not the capped,
  // maybe distance-sorted list), plus the selected page wherever it is.
  const tiles = useMemo(() => {
    const ranked = rankListings(visible, Infinity)
    const chosen = filtered.find((l) => l.id === selectedId)
    if (chosen && !ranked.some((l) => l.id === chosen.id)) ranked.push(chosen)
    return pickTiles(ranked, drawn.loose, selectedId)
  }, [visible, filtered, selectedId, drawn.loose])

  const pins = useMemo<PinSpec[]>(
    () =>
      tiles.map((listing) => {
        const selected = listing.id === selectedId
        return { listing, selected, named: selected && !isDesktop, refresh }
      }),
    [tiles, selectedId, isDesktop, refresh]
  )
  const squareKey = useMemo(() => tiles.map((l) => l.id).sort().join(','), [tiles])

  // Every listing stays in the source so a group counts everyone in it; the
  // dots of squares are hidden by filter (setSquareIds).
  const geojson = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: filtered.map((l) => ({
        type: 'Feature' as const,
        geometry: { type: 'Point' as const, coordinates: [l.lng, l.lat] },
        properties: { id: l.id },
      })),
    }),
    [filtered]
  )

  const legend: LegendMarks = {
    squares: tiles.length > 0,
    logoPins: tiles.some((l) => l.logoPin),
    plainPins: tiles.some((l) => !l.logoPin),
    // A dot shows only for a business standing on its own that is not a square.
    dots: visible.some((l) => drawn.loose.has(l.id) && !tiles.includes(l)),
    groups: drawn.groups,
    landmarks: drawn.landmarks,
  }

  // A card tap zooms in to street level. On a phone useFollowSelection makes
  // that move, so the pin lands in the middle of the strip above the sheet.
  const followZoom = useRef<number | null>(null)
  // Where the map was before a card opened one business (ticket 438), so the
  // list can offer the way back. A new search or the visitor's own move lets it go.
  const [backView, setBackView] = useState<{ search: string; center: [number, number]; zoom: number } | null>(null)
  useEffect(() => {
    if (!map) return
    const letGo = (e: { originalEvent?: unknown }) => {
      if (e.originalEvent) setBackView(null)
    }
    map.on('movestart', letGo)
    return () => {
      map.off('movestart', letGo)
    }
  }, [map])
  const holdView = useCallback(() => {
    const m = mapRef.current
    if (!m) return
    // Read from the window: See on Map drops `focus` from the address just before this.
    const search = new URLSearchParams(window.location.search).toString()
    const { lng, lat } = m.getCenter()
    const from = { search, center: [lng, lat] as [number, number], zoom: m.getZoom() }
    setBackView((held) => (held?.search === search ? held : from))
  }, [])
  const focusListing = useCallback(
    (listing: MapListing) => {
      select(listing.id)
      const m = mapRef.current
      if (!m) return
      holdView()
      if (!isDesktop) {
        followZoom.current = 13
        return
      }
      const view = { center: [listing.lng, listing.lat] as [number, number], zoom: Math.max(m.getZoom(), 13) }
      if (reduceMotion) m.jumpTo(view)
      else m.easeTo(view)
    },
    [reduceMotion, isDesktop, holdView, select]
  )

  usePinMarkers({ map, ready: mapReady, pins, hoverId, onSelect: (l) => select(l.id), onHover: setHoverId })
  useNearMeOverlay({ map, ready: mapReady, near })
  const selectedListing = useMemo(() => filtered.find((l) => l.id === selectedId) ?? null, [filtered, selectedId])
  const selectedMark = tiles.some((l) => l.id === selectedId) ? 'tile' : 'dot'
  useSelectionPopup({
    map,
    listing: selectedListing,
    mark: selectedMark,
    enabled: isDesktop,
    onClose: () => select(null),
    refresh,
  })
  useFollowSelection({
    map,
    ready: mapReady,
    enabled: !isDesktop,
    listing: selectedListing,
    mark: selectedMark,
    reduceMotion,
    boxRef: mapBoxRef,
    minZoomRef: followZoom,
    refresh,
  })
  useDotName(map, refresh && mapReady && !isDesktop && selectedMark === 'dot' ? selectedListing : null)

  const landmark = useMemo(() => LANDMARKS.find((l) => l.id === landmarkId) ?? null, [landmarkId])
  // From what the map shows, so a business opened from the card has its pin.
  const nearby = useMemo(() => (landmark ? nearbyListings(filtered, landmark) : []), [landmark, filtered])
  const openNearby = (listing: MapListing) => {
    focusListing(listing)
    // On a computer the business's own card takes the focus.
    if (isDesktop) return
    window.setTimeout(() => {
      document
        .querySelector<HTMLElement>(`[data-listing-id="${CSS.escape(listing.id)}"] :is(a, button)`)
        ?.focus({ preventScroll: true })
    }, 60)
  }

  // Map init
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return
    // The address's city, or on a bare map theirs (ticket 446). Camera only:
    // the city filter stays off, so everyone gets the same pins and counts.
    const opening =
      cityView(citySlug) ??
      (openOn && mapOpensOnCity(searchParams)
        ? (cityView(openOn.slug) ?? { center: openOn.center, zoom: OPENING_ZOOM })
        : undefined)
    // Back or Forward to this address opens where you left it (ticket 352),
    // and the city, Near Me and Cue's picks don't move the camera off it.
    const here = cameraAddress(window.location.pathname, window.location.search)
    const restored = cameBack(here) ? readCamera(here) : null
    if (restored) {
      cityFitted.current = true
      framedNear.current = nearKey
      framedCue.current = cueKey
    }
    const m = new maplibregl.Map({
      container: containerRef.current,
      style: buildMapStyle(
        tileTemplate(window.location.origin, 'metros'),
        tileTemplate(window.location.origin, 'us'),
        refresh
      ),
      ...(refresh && {
        transformRequest: (url: string, type?: string) => ({
          url: type === 'Glyphs' ? mapGlyphUrl(url, window.location.origin) : url,
        }),
      }),
      ...(restored
        ? { center: restored.center, zoom: restored.zoom }
        : opening
          ? { center: opening.center, zoom: opening.zoom }
          : { bounds: US_BOUNDS, fitBoundsOptions: { padding: usPadding(mapBoxRef.current) } }),
      attributionControl: { compact: true },
    })
    mapRef.current = m
    // Only the picture is hidden from assistive tech. The pins and controls that
    // live in the same container are labeled and reachable.
    m.getCanvas().setAttribute('aria-hidden', 'true')
    const stallTimer = window.setTimeout(() => {
      if (!m.loaded()) setTilesStalled(true)
    }, 10000)

    if (refresh) m.on('style.load', () => addRoadShield(m))
    m.on('load', () => {
      addLandmarkLayers(m, toLandmarkGeoJSON(), refresh)
      addListingLayers(m, refresh)
      const openGroup = (feature: MapGeoJSONFeature) => {
        setLandmarkId(null)
        const source = m.getSource('listings') as maplibregl.GeoJSONSource
        source.getClusterExpansionZoom(feature.properties!.cluster_id as number).then((zoom: number) => {
          const [lng, lat] = (feature.geometry as { coordinates: [number, number] }).coordinates
          if (reduceMotion) m.jumpTo({ center: [lng, lat], zoom })
          else m.easeTo({ center: [lng, lat], zoom })
        })
      }
      m.on('click', 'clusters', (e: MapLayerMouseEvent) => {
        const feature = e.features?.[0]
        if (feature) openGroup(feature)
      })
      m.on('click', 'dots', (e: MapLayerMouseEvent) => {
        const id = e.features?.[0]?.properties?.id as string | undefined
        if (id) select(id)
      })
      // closeOnClick is off so a pin-to-pin click can't tear down the card it
      // just opened. Clicking bare map still dismisses.
      m.on('click', (e) => {
        if (m.queryRenderedFeatures(e.point, { layers: [...DOT_LAYERS] }).length > 0) return
        const pick = pickAt(m, e.point, { coarse: window.matchMedia('(pointer: coarse)').matches, refresh })
        if (pick?.on === 'group') openGroup(pick.feature)
        else if (pick?.on === 'landmark') openLandmark(pick.id)
        else select(pick?.id ?? null)
      })
      const layers = [...DOT_LAYERS, LANDMARK_LAYER]
      for (const layer of layers) {
        m.on('mouseenter', layer, () => (m.getCanvas().style.cursor = 'pointer'))
        // Still a pointer when it leaves a landmark's name for the dot on it.
        m.on('mouseleave', layer, (e: MapLayerMouseEvent) => {
          m.getCanvas().style.cursor = m.queryRenderedFeatures(e.point, { layers }).length > 0 ? 'pointer' : ''
        })
      }
      // A business under the pointer lights its card.
      m.on('mousemove', 'dots', (e: MapLayerMouseEvent) => {
        const id = e.features?.[0]?.properties?.id as string | undefined
        setHoverId(id ?? null)
      })
      m.on('mouseleave', 'dots', () => setHoverId(null))
      m.on('moveend', () => {
        setViewNonce((n) => n + 1)
        rememberCamera(m)
      })
      m.on('idle', () => {
        const { loose, groups } = readLooseIds(m)
        const landmarks = m.queryRenderedFeatures({ layers: ['landmarks'] }).length > 0
        const zoom = m.getZoom()
        setDrawn((prev) =>
          prev.zoom === zoom &&
          prev.groups === groups &&
          prev.landmarks === landmarks &&
          prev.loose.size === loose.size &&
          [...loose].every((id) => prev.loose.has(id))
            ? prev
            : { zoom, loose, groups, landmarks }
        )
      })
      setMap(m)
      setMapReady(true)
      setTilesStalled(false)
    })
    m.on('error', (e) => {
      // Surface, never swallow: the list stays the reliable path.
      console.warn('[map] style/tile error:', e?.error?.message ?? e)
    })

    return () => {
      window.clearTimeout(stallTimer)
      m.remove()
      mapRef.current = null
      setMap(null)
      setMapReady(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // A new address (typing, a filter, Back within the map) takes the camera
  // with it, so Back from a business page returns to this view.
  useEffect(() => {
    if (map && mapReady) rememberCamera(map)
  }, [map, mapReady, address])

  useEffect(() => {
    if (!map || !mapReady) return
    ;(map.getSource('listings') as maplibregl.GeoJSONSource | undefined)?.setData(geojson)
  }, [map, mapReady, geojson])

  // The top bar grows and shrinks (chips, a sideways phone), and the canvas
  // follows its box, not only the window.
  useEffect(() => {
    const box = containerRef.current
    if (!map || !box || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => map.resize())
    observer.observe(box)
    return () => observer.disconnect()
  }, [map])

  useEffect(() => {
    if (!map || !mapReady) return
    setSquareIds(map, squareKey ? squareKey.split(',') : [])
  }, [map, mapReady, squareKey])

  // A selected or hovered business that is a dot shows it on the dot itself.
  useDotState(map, mapReady, 'selected', selectedId)
  useDotState(map, mapReady, 'hover', hoverId)

  function moveTo(center: [number, number], zoom: number) {
    const m = mapRef.current
    if (!m) return
    if (reduceMotion) m.jumpTo({ center, zoom })
    else m.flyTo({ center, zoom, duration: 1400 })
  }

  /**
   * Frames Cue's businesses. On a computer the open Cue panel covers the right
   * of the map, so they sit in what is left; never so much that nothing fits.
   */
  function fitPicks(picks: readonly MapListing[]) {
    fitListings(picks, 13)
  }

  function fitListings(picks: readonly MapListing[], maxZoom: number) {
    const m = mapRef.current
    if (!m) return
    const bounds = new maplibregl.LngLatBounds()
    for (const l of picks) bounds.extend([l.lng, l.lat])
    let padding: number | { top: number; bottom: number; left: number; right: number }
    if (isDesktop) {
      const width = m.getContainer().clientWidth
      const right = getAssistantState().open ? Math.max(60, Math.min(440, width - 260)) : 60
      padding = { top: 60, bottom: 60, left: 60, right }
    } else {
      padding = phonePadding(mapBoxRef.current)
    }
    m.fitBounds(bounds, { padding, maxZoom, duration: reduceMotion ? 0 : 1200 })
  }

  /**
   * One of the 13 cities, the whole country, or (from a Discover city the tabs
   * don't name) that city's own pins.
   */
  function flyToCity(slug: string) {
    const view = cityView(slug)
    if (view) return moveTo(view.center, view.zoom)
    const pins = slug === ALL_CITIES ? [] : listings.filter((l) => l.citySlug === slug)
    if (pins.length > 0) return fitListings(pins, 12)
    mapRef.current?.fitBounds(US_BOUNDS, {
      padding: usPadding(mapBoxRef.current),
      duration: reduceMotion ? 0 : 1400,
    })
  }

  // The camera follows the address's city: a tab, a link, Back. Cue's picks and
  // Go to a place move it themselves and say so here first.
  const cameraCity = useRef(citySlug)
  useEffect(() => {
    if (cameraCity.current === citySlug) return
    cameraCity.current = citySlug
    flyToCity(citySlug)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [citySlug])

  // A Discover city the tabs don't name opens on the whole country, then on its
  // pins once they load.
  const cityFitted = useRef(false)
  useEffect(() => {
    if (cityFitted.current || !mapReady || loading) return
    cityFitted.current = true
    if (citySlug !== ALL_CITIES && !cityView(citySlug)) flyToCity(citySlug)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, loading])

  /** Frames the whole radius, leaving room for the phone bar and sheet. */
  function fitNear(near: NearMe) {
    const m = mapRef.current
    if (!m) return
    const padding = isDesktop ? 40 : phonePadding(mapBoxRef.current)
    m.fitBounds(radiusBounds(near, near.radiusMiles), { padding, duration: reduceMotion ? 0 : 1200 })
  }

  // Near Me is Discover's (ticket 347): useLocate writes lat, lng and radius,
  // rounded to about a hundred metres, and the search reads them from there.
  // The position is never logged or stored. Whenever the address's location
  // changes (Near Me, a radius, Back), the map frames the whole radius.
  const nearKey = filters.near
    ? `${filters.near.lat},${filters.near.lng},${filters.near.radiusMiles}`
    : ''
  const framedNear = useRef('')
  useEffect(() => {
    if (!mapReady || nearKey === framedNear.current) return
    framedNear.current = nearKey
    if (filters.near) fitNear(filters.near)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, nearKey])
  const locateNotice =
    locateState === 'unsupported'
      ? 'Your browser can’t share its location.'
      : locateState === 'denied' || locateState === 'unavailable'
        ? 'We couldn’t get your location. Check that location access is allowed for this site.'
        : null

  function setRadius(radiusMiles: number) {
    if (filters.near) setParam('radius', String(radiusMiles))
  }

  /**
   * The words become the address's search without a history step, so Back
   * leaves the search rather than walking it letter by letter. Built from the
   * address as it is now; Cue's picks and the page go.
   */
  function replaceQuery(words: string) {
    window.clearTimeout(typeTimer.current)
    const q = words.trim()
    setTypedWords(q)
    window.history.replaceState(window.history.state, '', typedQueryHref(window.location.search, q))
  }

  /** Typing: the pins follow each key. Emptying the box clears the search at once. */
  function typeQuery(text: string) {
    placeRequest.current++
    setPlaceHit(null)
    setDraft(text)
    window.clearTimeout(typeTimer.current)
    if (text.trim() === '') {
      if (fromAddress.query !== '') replaceQuery('')
      return
    }
    typeTimer.current = window.setTimeout(() => replaceQuery(text), TYPE_PAUSE_MS)
  }

  /**
   * Enter in the search box: searches the words, the same as Discover, and asks
   * whether they name a place. A place miss shows nothing.
   */
  async function searchPlace() {
    const q = draft.trim()
    if (q !== fromAddress.query) replaceQuery(q)
    else window.clearTimeout(typeTimer.current)
    const request = ++placeRequest.current
    setPlaceHit(null)
    if (q.length < 2 || q.length > 100) return
    try {
      const res = await fetch(`/api/places/lookup?q=${encodeURIComponent(q)}`)
      if (!res.ok) return
      const body = (await res.json()) as { data: MapPlace | null }
      if (request === placeRequest.current) setPlaceHit(body.data ?? null)
    } catch {
      // A place miss never gets in the way of the pin filter.
    }
  }

  /**
   * Moves to the place and clears the words, so the pins there show. Near me
   * goes off too, or its radius would hide them, and no city tab claims the view.
   */
  function goToPlace() {
    if (!placeHit) return
    placeRequest.current++
    window.clearTimeout(typeTimer.current)
    moveTo([placeHit.lng, placeHit.lat], placeHit.zoom)
    setPlaceHit(null)
    setDraft('')
    cameraCity.current = ALL_CITIES
    setParams({ ...filterEntries({ query: '', near: null }, searchParams.get('sort')), city: '' })
  }

  /**
   * A new Cue answer with businesses on the map: show only those and frame
   * them (founder 2026-12-08). They win over the search, which stays in the
   * address beside them (`cue=`, one history step), and no city tab claims
   * the view. Show All or Back brings the search back. Worked out while
   * rendering, once the map knows its listings; the address waits for the
   * effect below.
   */
  const listingsReady = !loading && (mapReady || tilesStalled)
  if (cueTurn && cueTurn.id !== cueSeen && listingsReady) {
    setCueSeen(cueTurn.id)
    const picks = cueMapPicks(cueTurn.reply, listings)
    if (picks.length > 0) {
      setPlaceHit(null)
      select(null)
      // Words typed but not yet searched give way to Cue's answer.
      setDraft(fromAddress.query)
      setCueAnswer({ turnId: cueTurn.id, ids: picks.map((l) => l.id) })
    }
  }

  useEffect(() => {
    if (!cueAnswer) return
    placeRequest.current++
    window.clearTimeout(typeTimer.current)
    cameraCity.current = ALL_CITIES
    pushHistory(cuePicksHref(window.location.search, cueAnswer.ids))
    setCueOnMap({ turnId: cueAnswer.turnId, count: cueAnswer.ids.length })
  }, [cueAnswer])

  // Whenever the address's picks change (an answer, Back, Forward, a link
  // from the list), the map frames the ones it holds.
  const framedCue = useRef('')
  useEffect(() => {
    if (!cueKey) {
      framedCue.current = ''
      return
    }
    if (!listingsReady || cueKey === framedCue.current) return
    framedCue.current = cueKey
    const picks = listings.filter((l) => cueIds?.includes(l.id))
    if (picks.length > 0) fitPicks(picks)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listingsReady, cueKey])

  // "See on Map" on a Discover card (ticket 352): `focus=<id>` opens that pin
  // the way a pin tap does, once the pins are in. The address then drops
  // `focus`, so Back and a shared link show the search. A business with no
  // pin here just leaves the map on the search.
  // The pin opens on the next frame, after the map has settled its first view.
  const focusId = searchParams.get('focus')
  const focused = useRef<string | null>(null)
  useEffect(() => {
    if (!focusId || !listingsReady || focused.current === focusId) return
    focused.current = focusId
    const url = new URL(window.location.href)
    url.searchParams.delete('focus')
    window.history.replaceState(window.history.state, '', url.pathname + url.search)
    const listing = listings.find((l) => l.id === focusId)
    if (listing) requestAnimationFrame(() => focusListing(listing))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusId, listingsReady])

  // The search's results with no pin get a line, never a silent gap (ticket
  // 349): Discover's total less the pins, so the two add up to the list.
  const offMap =
    filters.searchIds && search.answer && !showingCue && !near
      ? offMapCount(search.answer.total, filtered.length)
      : null

  const cueCount = showingCue ? filtered.length : 0
  const cueSaid =
    cueCount === 1
      ? 'The map shows the business Cue found.'
      : cueCount > 1
        ? `The map shows the ${cueCount} businesses Cue found.`
        : ''

  // Show All, a new search, or leaving the map: See on Map has nothing to show.
  useEffect(() => {
    if (!showingCue) setCueOnMap(null)
  }, [showingCue])
  useEffect(() => () => setCueOnMap(null), [])

  // "671 On the Map" and "94 more have no map location" (ticket 438), for the
  // same search and city as the list. The second waits for the server's count.
  const cityScope = citySlug === ALL_CITIES ? null : citySlug
  const sent = searchQuery === null ? bare : search
  const counts: MapCounts | null = refresh
    ? {
        onMap:
          showingCue || cityScope === null ? filtered.length : filtered.filter((l) => l.citySlug === cityScope).length,
        off:
          showingCue || near || matchTyped || sent.pending || sent.failed ? null : offMapIn(sent.answer?.offMap, cityScope),
      }
    : null

  // The camera only: Cue's picks stay.
  const onCity = (slug: string) => {
    const params = new URLSearchParams(window.location.search)
    if (slug === ALL_CITIES) params.delete('city')
    else params.set('city', slug)
    const qs = params.toString()
    pushHistory(qs ? `/map?${qs}` : '/map')
  }

  const goBack =
    backView?.search === address
      ? () => {
          select(null)
          setBackView(null)
          const view = { center: backView.center, zoom: backView.zoom }
          if (reduceMotion) mapRef.current?.jumpTo(view)
          else mapRef.current?.easeTo(view)
        }
      : null

  const drawerProps = {
    citySlug,
    onCity,
    showingCue,
    onShowAll: () => setParam(CUE_PICKS_KEY, ''),
    onRadius: setRadius,
    isDesktop,
    reduceMotion,
    listings: inView,
    hoverId,
    inViewCount: visible.length,
    // Nothing is in view until the map can say what its bounds are. Without this the
    // list says "No businesses" for a moment, and the phone sheet jumps (ticket 272).
    loading: !loadError && (loading || searching || (!mapReady && !tilesStalled)),
    loadError,
    selectedId,
    onHover: setHoverId,
    onSelect: focusListing,
    near,
    // The address is the search, so the list view opens on the same one.
    discoverHref: listHref(address),
    offMap,
    counts,
    tab: fromSearchPage(searchParams) ? null : parseDiscoverTab(searchParams.get('tab')),
    onBack: goBack,
    refresh,
  }
  const message =
    locateNotice ??
    (search.failed ? 'Search is taking a break. The map is matching on its own for now.' : null) ??
    (tilesStalled ? 'Map imagery is taking a while. The list is live.' : null)

  return (
    <div
      // Turns on the map's CSS-only refresh rules in app/globals.css (ticket 434).
      data-discover={refresh ? 'new' : undefined}
      className="flex h-[calc(100dvh_-_3.5rem)] flex-col overflow-hidden md:h-[calc(100dvh_-_4rem)]"
    >
      {/* Discover's header in the same spot (ticket 348): one search, two views. */}
      <MapTopBar
        query={searchParams as unknown as URLSearchParams}
        draft={draft}
        onType={typeQuery}
        onSearch={searchPlace}
        placeHit={placeHit}
        onGoToPlace={goToPlace}
        facets={facets}
        citySlug={citySlug}
        onCity={onCity}
        refresh={refresh}
      />
      <div className="relative isolate flex min-h-0 flex-1">
      <MapDrawer {...drawerProps} slot="side" />
      {/* The Tester Tour's map step rings this (lib/tour/targets.ts). */}
      <div ref={mapBoxRef} data-tour="map" className="relative min-w-0 flex-1">
        <div ref={containerRef} className="h-full w-full" />
        {refresh && mapReady && (
          <MapGroups
            map={map}
            boxRef={mapBoxRef}
            reduceMotion={reduceMotion}
            onOpen={() => {
              setLandmarkId(null)
              holdView()
            }}
            onBack={goBack}
          />
        )}
        {map && mapReady && (
          <MapLandmarks map={map} boxRef={mapBoxRef} reduceMotion={reduceMotion} onOpen={openLandmark} />
        )}
        {isDesktop ? (
          <>
            <MapLegend marks={legend} refresh={refresh} />
            <MapControls
              onZoomIn={() => mapRef.current?.zoomIn()}
              onZoomOut={() => mapRef.current?.zoomOut()}
              onLocate={locate}
            />
          </>
        ) : refresh ? (
          <MapPhoneControls
            onZoomIn={() => mapRef.current?.zoomIn()}
            onZoomOut={() => mapRef.current?.zoomOut()}
            onLocate={locate}
          />
        ) : (
          // Moves the camera to the visitor, like the computer's controls.
          <button
            type="button"
            onClick={locate}
            aria-label="Near me, use my location"
            data-map-locate=""
            className="absolute right-3 top-3 z-20 flex size-11 items-center justify-center rounded-full bg-white text-ink shadow-[0_6px_20px_rgba(29,28,29,0.2)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
          >
            <LocateFixed className="size-5" aria-hidden="true" />
          </button>
        )}
        {message && (
          <p
            role="status"
            className={cn(
              'absolute right-4 top-4 z-30 max-w-[280px] rounded-xl bg-ground px-3.5 py-2.5 text-xs text-white shadow-lg max-lg:top-auto',
              // Beside the round Ask Cue, which has that corner (ticket 437), and over the credit.
              refresh
                ? 'max-lg:bottom-[calc(var(--map-sheet-h,22rem)+2.75rem)] max-lg:left-20'
                : 'max-lg:bottom-[calc(var(--map-sheet-h,22rem)+0.75rem)] max-lg:left-4'
            )}
          >
            {message}
          </p>
        )}
        {/* A landmark's story lies over the phone's sheet, which is out of reach until it closes. */}
        <div className="contents" inert={landmark !== null}>
          <MapDrawer {...drawerProps} slot="overlay" />
        </div>
        {map && landmark && (
          <MapLandmarkStory
            key={landmark.id}
            map={map}
            landmark={landmark}
            nearby={nearby}
            isDesktop={isDesktop}
            boxRef={mapBoxRef}
            reduceMotion={reduceMotion}
            refresh={refresh}
            onListing={openNearby}
            onClose={() => setLandmarkId(null)}
          />
        )}
        <p role="status" className="sr-only">
          {cueSaid}
        </p>
        {/* With the refresh the switch is in the top row at every width (ticket 437). */}
        {!refresh && <ViewPill href={listHref(address)} to="list" refresh={refresh} />}
      </div>
      </div>
    </div>
  )
}

/** Sets one feature-state flag on one listing's dot, clearing the last one. */
function useDotState(map: MlMap | null, ready: boolean, flag: 'selected' | 'hover', id: string | null) {
  const last = useRef<string | null>(null)
  useEffect(() => {
    if (!map || !ready || !map.getSource('listings')) return
    if (last.current && last.current !== id) {
      map.setFeatureState({ source: 'listings', id: last.current }, { [flag]: false })
    }
    if (id) map.setFeatureState({ source: 'listings', id }, { [flag]: true })
    last.current = id
  }, [map, ready, flag, id])
}
