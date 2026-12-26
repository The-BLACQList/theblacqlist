'use client'

/**
 * The Collective (tickets 167 and 171): concept D, layout B from the round
 * 17 workshop. Every published business is on the map; a line shows from one
 * counted receipt, and a dollar figure once enough are counted (ticket 250).
 * Ticket 247 made it the whole page: an opening title over the map that
 * settles into the HUD, and Recenter (button, R, double-click). Ticket 248:
 * on a phone the map is a slow preview in the page, and Enter The Collective
 * opens it full-screen, where it owns every gesture and Back closes it.
 * Ticket 249: while real activity is thin it opens on sample data, with a
 * Demo / Live switch and a Sample Data badge always on screen.
 *
 * The HUD is plain HTML and renders first. The Three.js scene loads on its
 * own chunk after mount, and only when the device can draw it. If it can't
 * (no WebGL, low power, lost context, chunk failed), the list shows with the
 * same totals. Every rule about names, floors and motion lives in
 * lib/spend/silo-layout.ts.
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import Link from 'next/link'

import { GoldBrandMark } from '@/components/ui/gold-brand-mark'
import { useReportOpener } from '@/lib/feedback/reportBridge'
import { AGGREGATE_MIN_CONTRIBUTORS } from '@/lib/spend/aggregate-privacy'
import {
  DEMO_ARRIVAL,
  DEMO_INTRO_LINE,
  SAMPLE_BADGE,
  SAMPLE_NOTE,
  VIEW_COOKIE,
  VIEW_COOKIE_MAX_AGE,
  buildDemoCollective,
  demoDollarTrail,
  TICKER_ROWS,
  recentDemoArrivals,
  trailStops,
  type CollectiveView,
} from '@/lib/spend/collective-demo'
import { pickYourLine } from '@/lib/spend/your-line'

import {
  CATEGORY_FAMILIES,
  FALLBACK_FAMILY_INDEX,
  SILO_FLOORS,
  buildFloors,
  businessDisplayName,
  businessFiguresText,
  businessesPerFloor,
  crowdAnchor,
  formatDollars,
  gapLabel,
  gapsPerFloor,
  placeBusinesses,
  INTRO,
  introPlays,
  SILO,
  siloGaps,
  ZOOM,
  type ColorBy,
  type Point3,
  type SiloBusiness,
  type SiloGap,
} from '@/lib/spend/silo-layout'
import {
  CROWD,
  buildString,
  newMemo,
  pathMemo,
  pathThrough,
  stepMemo,
  type StepDir,
  type StringMemo,
} from '@/lib/spend/silo-string'
import { FloorIcon } from './floor-icons'
import type { SceneString, SiloNav, SiloSceneProps } from './SiloScene'
import { SceneBoundary, SiloList, type SiloCityRow } from './SiloList'
import { SiloMore } from './SiloMore'
import {
  BusinessDetails,
  ShortcutsToggle,
  SiloCard,
  SiloGauge,
  SiloKeyMap,
  SiloLegend,
  SiloTicker,
  TRAIL_NOTE,
  TRAIL_TITLE,
  type SiloTickerItem,
  type SiloTrailView,
} from './SiloPanels'
import { ViewBar } from './SiloViewBar'
import { StringChips, StringStrip, type Project } from './SiloString'
import {
  readShortcutsOn,
  useCompactStage,
  useDocumentVisible,
  usePrefersReducedMotion,
  useSiloSupport,
  writeShortcutsOn,
} from './use-silo-support'
import './silo.css'

type Scene = ComponentType<SiloSceneProps>

/** The phone stage, where the card is a bottom sheet. Matches silo.css. */
const PHONE_STAGE = '(max-width: 759px) and (min-height: 501px)'

/** A sideways phone, where the card is a right panel. Matches silo.css. */
const SIDEWAYS_STAGE = '(max-height: 500px)'

/** The sheet still counts as on the bottom edge this far above it, because a
    collapsed iOS toolbar opens a gap under the stage. */
const SHEET_EDGE_PX = 120

/** Whole String over Recenter, above the card, with room to spare. */
const TOOLS_PX = 116

/** Name labels the scene can place at once (round 17 shows about ten). */
const LABEL_POOL = 12

/** How far one press of an arrow key moves, as a share of the silo. */
const KEY_TRAVEL = 0.05
/** How far one press of a left or right arrow turns the map, in radians. */
const KEY_TURN = 0.26

/**
 * Lifts the site's pills over the sheet with the same hooks /map uses
 * (globals.css), and gives the hint the sheet's height. 0 lets them drop back.
 * On a sideways phone sidePx is the card's width, and the pills move off the
 * floors and the card instead.
 */
function writeSheetLift(section: HTMLElement, sheetPx: number, liftPx: number, sidePx = 0) {
  section.style.setProperty('--silo-sheet-h', `${sheetPx}px`)
  if (liftPx > 0) {
    document.documentElement.style.setProperty('--map-sheet-h', `${liftPx}px`)
    section.setAttribute('data-map-sheet', '')
  } else {
    document.documentElement.style.removeProperty('--map-sheet-h')
    section.removeAttribute('data-map-sheet')
  }
  if (sidePx > 0) {
    document.documentElement.style.setProperty('--map-card-w', `${sidePx}px`)
    section.setAttribute('data-map-side', '')
  } else {
    document.documentElement.style.removeProperty('--map-card-w')
    section.removeAttribute('data-map-side')
  }
}

interface Props {
  /** Both null while the community totals are held (ticket 286). */
  totalSpentCents: number | null
  receiptCount: number | null
  businesses: readonly SiloBusiness[]
  cities: readonly SiloCityRow[]
  ticker: readonly SiloTickerItem[]
  /** `?you=1` or `?you=<listing id>`: open focused on the reader's own business. */
  focusYou: boolean
  /** The business a `?you=<listing id>` link names (ticket 298). */
  focusYouId?: string | null
  /** Sample data or the real map, picked on the server (ticket 249). */
  initialView: CollectiveView
  /** The page's headline, shown as the opening title over the map (ticket 247). */
  headline: string
  /** Add a Receipt (or Sign In), in the HUD and the opening title. */
  cta?: ReactNode
  /** How It Works, for the More sheet. */
  steps?: ReactNode
  /** The tightened Collective (tickets 494 to 498, FEATURE_COLLECTIVE_TIGHTEN). */
  tighten?: boolean
}

/**
 * The opening: holding the title until the scene draws, playing, cut short by
 * the reader, or over.
 */
type IntroState = 'wait' | 'play' | 'skip' | 'done'

/** A sample dollar's trail (ticket 249): business ids, top floor first. */
interface DollarTrail {
  ids: readonly string[]
  stop: number
}

/** Where the reader is on a string (ticket 497). The stop itself is `selectedId`. */
interface StringState {
  /** The business the string was picked from. Null on a trail. */
  anchorId: string | null
  /** The stop is the Shoppers, as a group. */
  atCrowd: boolean
  /** Showing the whole string at once. */
  whole: boolean
  /** Moving by hand, away from the stop's own view. */
  riding: boolean
  /** A business tapped that isn't on the string. */
  peekId: string | null
  /** The strip is pulled open for its details. */
  open: boolean
  memo: StringMemo
  /** Goes up by one to have the camera frame the stop, or the string. */
  cue: number
}

const STRING_REST: StringState = {
  anchorId: null,
  atCrowd: false,
  whole: false,
  riding: false,
  peekId: null,
  open: false,
  memo: newMemo(),
  cue: 0,
}

/** A fresh string, or none. */
const freshString =
  (anchorId: string | null) =>
  (s: StringState): StringState => ({ ...STRING_REST, anchorId, cue: s.cue + 1 })

/** Phone full screen lands on Shops, the first floor with businesses to tap. */
const LANDING_FLOOR = 1
const LANDING_MS = 900

/** Each stop holds this long before the trail moves on, while motion is on. */
const TRAIL_STEP_MS = 8000

/** How long a cut-short opening takes to fade. Matches silo.css. */
const INTRO_SKIP_MS = 320

/** Once the scene mounts, a beat for its first frames before the opening plays. */
const INTRO_DRAW_MS = 200

/** The history entry full-screen adds, so the phone's Back closes it (ticket 248). */
const FULL_STATE = 'siloFull'
/** The one a lit string adds on top, so Back clears the string first (ticket 499). */
const STRING_ENTRY = 'siloString'

function entryHas(key: string): boolean {
  const state: unknown = window.history.state
  return !!state && typeof state === 'object' && key in state
}
const isFullEntry = () => entryHas(FULL_STATE)
const isStringEntry = () => entryHas(STRING_ENTRY)

/** Adds a history entry at this address, keeping what Next.js stores on the current one. */
function pushEntry(key: string) {
  const state: unknown = window.history.state
  const base = state && typeof state === 'object' ? state : {}
  window.history.pushState({ ...base, [key]: true }, '')
}

/** Remembers the Demo / Live choice, and keeps a `?view=` in the URL in step. */
function rememberView(view: CollectiveView) {
  document.cookie = `${VIEW_COOKIE}=${view}; Max-Age=${VIEW_COOKIE_MAX_AGE}; Path=/flow-map; SameSite=Lax`
  keepViewInUrl(view)
}

function keepViewInUrl(view: CollectiveView) {
  const url = new URL(window.location.href)
  if (url.searchParams.has('view')) {
    url.searchParams.set('view', view)
    window.history.replaceState(window.history.state, '', url)
  }
}

/** Short, so it fits one line on a phone. Its hidden label names the two it means (ticket 286). */
const KPIS_HELD_LINE = `Totals show at ${AGGREGATE_MIN_CONTRIBUTORS} shoppers.`

export function SiloExperience({
  totalSpentCents: realSpentCents,
  receiptCount: realReceiptCount,
  businesses: realBusinesses,
  cities: realCities,
  ticker: realTicker,
  focusYou,
  focusYouId = null,
  initialView,
  headline,
  cta,
  steps,
  tighten = false,
}: Props) {
  const support = useSiloSupport()
  const reducedMotion = usePrefersReducedMotion()
  const docVisible = useDocumentVisible()
  const compact = useCompactStage()
  // Phone full-screen (ticket 248). Only a phone stage opens it.
  const [fullAsked, setFullAsked] = useState(false)
  const full = fullAsked && compact

  // Demo or Live (ticket 249). The sample is built here, not sent by the server.
  const [view, setView] = useState<CollectiveView>(initialView)
  const demo = useMemo(() => (view === 'demo' ? buildDemoCollective() : null), [view])
  const businesses = demo?.businesses ?? realBusinesses
  const totalSpentCents = demo ? demo.totalSpentCents : realSpentCents
  const receiptCount = demo ? demo.receiptCount : realReceiptCount
  const cities = demo ? [] : realCities
  // The sample's newest arrival, counted in DEMO_ARRIVAL.everyMs steps.
  const [arrivalSeq, setArrivalSeq] = useState<number | null>(null)
  // Follow a Dollar (demo only): a sample trail from a shop down to a grower.
  const [trail, setTrail] = useState<DollarTrail | null>(null)
  const trailCount = useRef(0)
  // Ticket 496: once the reader leaves the stop, the trail waits for them.
  const [trailHeld, setTrailHeld] = useState(false)
  const [string, setString] = useState<StringState>(STRING_REST)
  const [stringAway, setStringAway] = useState(false)
  // Ticket 499: set while we step off a cleared string's history entry ourselves.
  const droppingEntry = useRef(false)
  const onBackRef = useRef<(ours: boolean) => void>(() => {})
  const projectRef = useRef<Project | null>(null)
  const dollarBtnRef = useRef<HTMLButtonElement>(null)

  const [Scene, setScene] = useState<Scene | null>(null)
  const [chunkFailed, setChunkFailed] = useState(false)
  const [contextLost, setContextLost] = useState(false)
  const [canvasKey, setCanvasKey] = useState(0)
  const [mapAnyway, setMapAnyway] = useState(false)
  const [listChosen, setListChosen] = useState(false)

  const [colorBy, setColorBy] = useState<ColorBy>('category')
  const [filter, setFilter] = useState<Set<string>>(() => new Set())
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [selectedGap, setSelectedGap] = useState<SiloGap | null>(null)
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [focusFloor, setFocusFloor] = useState<number | null>(null)
  // Where the camera is heading, from the scene. Picks and scrolls both land here.
  const [liveFloor, setLiveFloor] = useState(0)
  const [hintGone, setHintGone] = useState(false)
  const [paused, setPaused] = useState(false)
  const [inView, setInView] = useState(true)
  const [moreOpen, setMoreOpen] = useState(false)
  const [keysOpen, setKeysOpen] = useState(false)
  // Read once on the client. The toggle isn't in the first paint (the key map
  // and More start closed), so the server's `true` never shows.
  const [shortcutsOn, setShortcutsOn] = useState(readShortcutsOn)
  const [status, setStatusText] = useState('')
  // The same words twice in a row are silent, so the repeat gets an invisible change.
  const setStatus = useCallback((text: string) => {
    setStatusText((prev) => (prev === text ? `${text}\u200b` : text))
  }, [])

  const sectionRef = useRef<HTMLElement>(null)
  const navRef = useRef<SiloNav>(null)
  const moreBtnRef = useRef<HTMLButtonElement>(null)
  // Signed in, the Report a Problem pill is mounted; on a computer it hides here
  // and the report lives in More (ticket 336).
  const openReport = useReportOpener()
  const enterBtnRef = useRef<HTMLButtonElement>(null)
  const keysBtnRef = useRef<HTMLButtonElement>(null)
  const focusAfterSwap = useRef(false)
  const saidFloor = useRef(0)
  const hoverTagRef = useRef<HTMLDivElement>(null)
  const youTagRef = useRef<HTMLDivElement>(null)
  const [wholeTower, setWholeTower] = useState(false)
  // The server can't know the reader's motion setting or scroll, so the opening
  // starts as waiting and the first effect decides (ticket 247).
  const [intro, setIntro] = useState<IntroState>('wait')
  const [zoom, setZoom] = useState(0)
  const shape = SILO
  const labelsRef = useRef<HTMLDivElement>(null)
  const gapLabelsRef = useRef<HTMLDivElement>(null)

  // ── Derived data ──
  const floors = useMemo(() => buildFloors(totalSpentCents), [totalSpentCents])
  const counts = useMemo(() => businessesPerFloor(businesses), [businesses])
  const placed = useMemo(
    () => new Map(placeBusinesses(businesses, shape).map((p) => [p.id, p])),
    [businesses, shape]
  )
  const visible = useMemo(
    () =>
      businesses.map((b) => {
        if (filter.size === 0) return true
        if (colorBy === 'level') return filter.has(b.level)
        return filter.has(familyKey(b))
      }),
    [businesses, filter, colorBy]
  )
  const gaps = useMemo(() => siloGaps(businesses), [businesses])
  const gapCounts = useMemo(() => gapsPerFloor(gaps), [gaps])
  const linkedCount = useMemo(() => businesses.filter((b) => b.linked).length, [businesses])
  const demoLinked = useMemo(() => (demo ? demo.businesses.filter((b) => b.linked) : []), [demo])
  const ticker: readonly SiloTickerItem[] = useMemo(() => {
    if (!demo) return realTicker
    if (arrivalSeq === null) return []
    return recentDemoArrivals(arrivalSeq, demoLinked.length, TICKER_ROWS).map((i, k) => ({
      id: `demo-${arrivalSeq - k}`,
      label: businessDisplayName(demoLinked[i]!),
      when: k === 0 ? 'just now' : 'moments ago',
    }))
  }, [demo, demoLinked, arrivalSeq, realTicker])
  const youList = useMemo(() => businesses.filter((b) => b.isYou), [businesses])
  const youFloors = useMemo(() => new Set(youList.map((b) => b.floorIndex)), [youList])
  const selected = businesses.find((b) => b.id === selectedId) ?? null
  const hovered = businesses.find((b) => b.id === hoveredId) ?? selected
  const you = youList[0] ?? null
  // Ticket 298: the business a `?you` link opens on, counted or in review, or
  // one the reader owns (ticket 320). Its line draws in once. Never in Demo, which holds no line of the reader's.
  const youTarget = useMemo(
    () => (demo ? null : pickYourLine(businesses, focusYouId)),
    [demo, businesses, focusYouId]
  )
  // A trail is on only while its stop is the open business, so any other pick,
  // Escape or a switch to Live ends it without an effect.
  const activeTrail = demo && trail && selectedId === trail.ids[trail.stop] ? trail : null

  const trailIds = activeTrail?.ids
  const trailStop = activeTrail?.stop ?? -1

  // ── The string (ticket 497) ──
  const byId = useMemo(() => new Map(businesses.map((b) => [b.id, b])), [businesses])
  const picked = selectedId !== null
  const { anchorId } = string
  const stringModel = useMemo(() => {
    if (!tighten) return null
    const supply = demo?.supply ?? []
    if (trailIds) return buildString(trailIds[0]!, businesses, supply, placed, trailIds)
    if (!anchorId || !picked) return null
    return buildString(anchorId, businesses, supply, placed, null)
  }, [tighten, demo, trailIds, anchorId, picked, businesses, placed])
  const stopId = string.atCrowd ? CROWD : (selectedId ?? '')
  /** One stop a floor, top to bottom, through the one the reader is at. */
  const stringPath = useMemo(() => {
    if (!stringModel || !stopId) return []
    const pick = byId.get(stringModel.pickId)
    return pathThrough(stringModel, string.memo, stopId).flatMap((id) => {
      const p: Point3 | undefined =
        id === CROWD ? crowdAnchor(pick?.familyIndex ?? 0, shape) : placed.get(id)
      return p ? [{ id, p, floor: byId.get(id)?.floorIndex ?? 0 }] : []
    })
  }, [stringModel, stopId, string.memo, placed, byId, shape])
  const canWhole = stringPath.length > 1
  const sceneString = useMemo((): SceneString | null => {
    if (!stringModel) return null
    const i = stringPath.findIndex((x) => x.id === stopId)
    const at = stringPath[i]
    if (!at) return null
    const near = [stringPath[i - 1], stringPath[i + 1]].filter((x) => x !== undefined)
    const points: Point3[] = [...stringModel.spot.ids].flatMap((id) => placed.get(id) ?? [])
    const head = stringPath[0]
    if (head?.id === CROWD) points.push(head.p)
    return {
      spot: stringModel.spot,
      crowd: stringModel.crowd,
      path: stringPath.map((x) => x.p),
      points,
      at: at.p,
      near: near.map((x) => x.p),
      nearIds: near.map((x) => x.id),
      floor: at.floor,
      whole: string.whole,
      cue: string.cue,
    }
  }, [stringModel, stringPath, stopId, placed, string.whole, string.cue])
  const stopFloor = string.atCrowd ? 0 : (selected?.floorIndex ?? null)
  const stringFloor = stringModel && !string.riding ? stopFloor : null

  // ── Which view ──
  const canMap = support === 'ok' || (support === 'low-power' && mapAnyway)
  const wantMap = canMap && !listChosen && !contextLost && !chunkFailed
  const motion = !paused && !reducedMotion
  const active = inView && docVisible && !moreOpen

  // The sample's ticker follows its arrivals, and rests with the motion.
  const arriving = !!demo && motion && active
  useEffect(() => {
    if (!arriving) return
    const tick = () => setArrivalSeq(Math.floor(Date.now() / DEMO_ARRIVAL.everyMs))
    tick()
    const id = window.setInterval(tick, DEMO_ARRIVAL.everyMs / 4)
    return () => window.clearInterval(id)
  }, [arriving])

  useEffect(() => {
    if (!wantMap || Scene) return
    let cancelled = false
    import('./SiloScene')
      .then((m) => {
        if (!cancelled) setScene(() => m.default)
      })
      .catch(() => {
        if (!cancelled) setChunkFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [wantMap, Scene])

  useEffect(() => {
    const el = sectionRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([entry]) => setInView(entry?.isIntersecting ?? true))
    io.observe(el)
    return () => io.disconnect()
  }, [])

  // The opening: decide once, then listen for the reader's first move.
  useEffect(() => {
    const section = sectionRef.current
    const plays = introPlays({
      reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      scrolled: window.scrollY > 10,
      focusYou,
    })
    if (!plays) {
      const t = window.setTimeout(() => setIntro('done'), 0)
      return () => window.clearTimeout(t)
    }
    const skip = () => {
      setIntro((v) => (v === 'wait' || v === 'play' ? 'skip' : v))
      off()
    }
    const opts = { passive: true } as const
    function off() {
      section?.removeEventListener('pointerdown', skip)
      section?.removeEventListener('wheel', skip)
      section?.removeEventListener('keydown', skip)
      window.removeEventListener('scroll', skip)
    }
    section?.addEventListener('pointerdown', skip, opts)
    section?.addEventListener('wheel', skip, opts)
    section?.addEventListener('keydown', skip)
    window.addEventListener('scroll', skip, opts)
    return off
  }, [focusYou])

  // ── Actions ──
  const selectBusiness = useCallback(
    (b: SiloBusiness | null) => {
      setTrail(null)
      setSelectedId(b?.id ?? null)
      setString(freshString(b?.id ?? null))
      if (b) {
        setFocusFloor(null)
        setSelectedGap(null)
        setStatus(
          `Showing ${businessDisplayName(b)}${b.isOwned ? ', your business' : ''}${b.isYou ? ', you shopped here' : ''}. ${businessFiguresText(b)}`
        )
      }
    },
    [setStatus]
  )

  const findMe = useCallback(() => {
    if (youList.length === 0) return
    const i = youList.findIndex((b) => b.id === selectedId)
    selectBusiness(youList[(i + 1) % youList.length]!)
  }, [youList, selectedId, selectBusiness])

  const focusedYouOnce = useRef(false)
  useEffect(() => {
    if (!focusYou || focusedYouOnce.current || !youTarget) return
    focusedYouOnce.current = true
    selectBusiness(youTarget)
  }, [focusYou, youTarget, selectBusiness])

  const selectGap = useCallback(
    (g: SiloGap | null) => {
      setTrail(null)
      setSelectedGap(g)
      if (g) {
        setSelectedId(null)
        setString(freshString(null))
        setFocusFloor(null)
        setStatus(`${gapLabel(g)}.`)
      }
    },
    [setStatus]
  )

  function clearCard() {
    setTrail(null)
    setSelectedId(null)
    setSelectedGap(null)
    setFocusFloor(null)
    if (stringModel) {
      setString(freshString(null))
      setStatus('String cleared.')
      // The strip and its X are gone, so focus goes back to the map.
      sectionRef.current?.focus({ preventScroll: true })
    } else setStatus('Showing every floor.')
  }

  /** The X on the strip, and the phone's Back. */
  function clearString() {
    if (activeTrail) endTrail()
    else clearCard()
  }

  /** Goes to a stop on the string: up or down a line, or across to another one. */
  function goStop(id: string, dir: StepDir) {
    if (!stringModel) return
    setString((s) => ({
      ...s,
      atCrowd: id === CROWD,
      whole: false,
      riding: false,
      peekId: null,
      memo: stepMemo(stringModel, s.memo, stopId, id, dir),
      cue: s.cue + 1,
    }))
    setFocusFloor(null)
    setHintGone(true)
    setTrailHeld(true)
    if (id === CROWD) {
      setStatus('Shoppers. The string starts here.')
      return
    }
    const i = activeTrail ? activeTrail.ids.indexOf(id) : -1
    if (activeTrail && i >= 0) {
      showStop({ ...activeTrail, stop: i })
      return
    }
    setSelectedId(id)
    const b = byId.get(id)
    if (b) setStatus(`${businessDisplayName(b)}, ${SILO_FLOORS[b.floorIndex]!.short}.`)
  }

  function showWhole(on: boolean) {
    setString((s) => ({ ...s, whole: on, riding: false, peekId: null, cue: s.cue + 1 }))
    setFocusFloor(null)
    setStatus(on ? 'Showing the whole string.' : 'Back to your stop.')
  }

  /** The middle button: the whole string while one is on, the whole tower otherwise. */
  function toggleWhole() {
    if (canWhole) showWhole(!string.whole)
    else navRef.current?.wholeTower()
  }

  /** A tap on a dot. Null is the open business tapped again. */
  function tapOnMap(id: string | null) {
    const b = id === null ? null : (byId.get(id) ?? null)
    if (!stringModel) selectBusiness(b)
    else if (b && stringModel.spot.ids.has(b.id)) goStop(b.id, 'side')
    else if (b) {
      setString((s) => ({ ...s, peekId: b.id }))
      setStatus(`${businessDisplayName(b)}. Not on this string.`)
    } else if (selectedId !== null && (string.whole || string.riding || string.atCrowd)) {
      goStop(selectedId, 'side')
    } else if (activeTrail) endTrail()
    else clearCard()
  }

  function closePeek() {
    setString((s) => ({ ...s, peekId: null }))
    const b = byId.get(stopId ?? '')
    setStatus(b ? `Back to ${businessDisplayName(b)}.` : 'Back to your string.')
  }

  function leaveStop() {
    setTrailHeld(true)
    setString((s) => ({ ...s, riding: true, whole: false }))
  }

  function pickFloor(i: number) {
    // A string holds while the reader rides to another floor (ticket 496), and
    // its own floors go to the stop there (ticket 497).
    if (stringModel) {
      setTrailHeld(true)
      const id = stringPath.find((x) => x.floor === i)?.id ?? stringModel.floors.get(i)?.[0]
      if (id) {
        goStop(id, 'side')
        return
      }
      setString((s) => ({ ...s, riding: true, whole: false, peekId: null }))
      setFocusFloor(i)
      setStatus(`${SILO_FLOORS[i]!.short}. Not on this string.`)
      return
    }
    setTrail(null)
    setSelectedId(null)
    setSelectedGap(null)
    const next = focusFloor === i ? null : i
    setFocusFloor(next)
    setStatus(
      next === null ? 'Showing every floor.' : `Showing the ${SILO_FLOORS[i]!.short} floor.`
    )
  }

  function changeLiveFloor(floor: number) {
    setLiveFloor(floor)
    if (floor > 0 && !tighten) setHintGone(true)
    // Riding onto one of the string's floors makes its business the stop.
    if (!stringModel || !string.riding || activeTrail) return
    const on = stringPath.find((x) => x.floor === floor)
    if (!on || on.id === stopId) return
    const path = stringPath.map((x) => x.id)
    setString((s) => ({ ...s, atCrowd: on.id === CROWD, memo: pathMemo(s.memo, path) }))
    if (on.id !== CROWD) setSelectedId(on.id)
  }

  const enterFull = useCallback(() => {
    if (!isFullEntry()) pushEntry(FULL_STATE)
    setFullAsked(true)
    setStatus(
      'Full screen. Swipe up or down to ride the tower, sideways to turn, two fingers to look up or down. Back to close.'
    )
  }, [setStatus])

  /** The X and Escape step back off the entry, so Back stays in step. */
  const exitFull = useCallback(() => {
    if (!isFullEntry()) setFullAsked(false)
    // A lit string has its own entry above full-screen's; step off both.
    else window.history.go(isStringEntry() && !droppingEntry.current ? -2 : -1)
  }, [])

  // Back clears a lit string first, then closes full-screen (tickets 248, 499).
  // The X on full-screen arrives here too, already past both entries.
  useEffect(() => {
    if (!fullAsked) return
    const onPop = () => {
      const ours = droppingEntry.current
      droppingEntry.current = false
      if (!isFullEntry()) setFullAsked(false)
      else onBackRef.current(ours)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [fullAsked])

  // A reload, or Back from a listing, lands on entries whose full-screen is
  // gone. Step off them, so no Back press does nothing. `?you` reopens it.
  useEffect(() => {
    if (!tighten || focusYou || !isFullEntry()) return
    const t = window.setTimeout(() => window.history.go(isStringEntry() ? -2 : -1), 0)
    return () => window.clearTimeout(t)
  }, [tighten, focusYou])

  // Full-screen holds the page still and takes focus; closing hands focus back.
  const wasFull = useRef(false)
  useEffect(() => {
    const root = document.documentElement
    if (full) {
      wasFull.current = true
      root.classList.add('silo-full-lock')
      sectionRef.current?.focus({ preventScroll: true })
      return () => root.classList.remove('silo-full-lock')
    }
    if (wasFull.current) {
      wasFull.current = false
      enterBtnRef.current?.focus({ preventScroll: true })
      setStatus('Full screen closed.')
    }
  }, [full, setStatus])

  // Ticket 497: full screen opens on Shops, unless the reader has moved or picked.
  const landed = useRef(false)
  useEffect(() => {
    landed.current = false
  }, [full])
  useEffect(() => {
    if (!tighten || !full || landed.current) return
    if (picked) {
      landed.current = true
      return
    }
    const t = window.setTimeout(() => {
      if (landed.current) return
      landed.current = true
      setFocusFloor((f) => f ?? LANDING_FLOOR)
    }, LANDING_MS)
    return () => window.clearTimeout(t)
  }, [tighten, full, picked])

  // `?you=1` on a phone opens full-screen, where the card can show (ticket 248).
  const fullForYouOnce = useRef(false)
  useEffect(() => {
    if (!focusYou || !youTarget || !compact || fullForYouOnce.current) return
    fullForYouOnce.current = true
    const t = window.setTimeout(enterFull, 0)
    return () => window.clearTimeout(t)
  }, [focusYou, youTarget, compact, enterFull])

  function recenter() {
    if (stringModel) {
      showWhole(false)
      return
    }
    navRef.current?.recenter()
    setStatus('Back to the starting view.')
  }

  function switchView(next: CollectiveView) {
    if (next === view) return
    setView(next)
    setTrail(null)
    setSelectedId(null)
    setString(freshString(null))
    setSelectedGap(null)
    setHoveredId(null)
    setFocusFloor(null)
    setFilter(new Set())
    rememberView(next)
    setStatus(
      next === 'demo'
        ? `Showing sample data. ${SAMPLE_NOTE}`
        : 'Showing live data from The BLACQList.'
    )
  }

  /** Opens one stop of the trail: the camera flies to it, the card tells it. */
  function showStop(next: DollarTrail) {
    if (!demo) return
    const stops = trailStops(demo.businesses, next.ids)
    const s = stops[next.stop]
    if (!s) return
    setTrail(next)
    setString((s) => ({
      ...s,
      anchorId: null,
      atCrowd: false,
      whole: false,
      riding: false,
      peekId: null,
      cue: s.cue + 1,
    }))
    setSelectedId(next.ids[next.stop]!)
    setSelectedGap(null)
    setFocusFloor(null)
    setHintGone(true)
    setStatus(`Stop ${next.stop + 1} of ${stops.length}: ${s.name}. ${s.text}`)
  }

  function startTrail() {
    if (!demo) return
    const ids = demoDollarTrail(demo.businesses, demo.supply, trailCount.current++)
    if (ids.length === 0) return
    // Every stop shows, whatever the key was hiding.
    setFilter(new Set())
    setTrailHeld(false)
    setString(freshString(null))
    showStop({ ids, stop: 0 })
  }

  function nextStop() {
    if (!activeTrail) return
    if (activeTrail.stop + 1 >= activeTrail.ids.length) startTrail()
    else showStop({ ...activeTrail, stop: activeTrail.stop + 1 })
  }

  function endTrail() {
    setTrail(null)
    setSelectedId(null)
    setString(freshString(null))
    setStatus('Trail ended.')
    dollarBtnRef.current?.focus({ preventScroll: true })
  }

  // The trail plays itself while motion is on; Next Stop skips ahead, and Pause
  // (or the device's less-motion setting) holds it on the current stop.
  const nextStopRef = useRef(nextStop)
  useEffect(() => {
    nextStopRef.current = nextStop
  })
  const lookingAway = string.whole || string.peekId !== null
  useEffect(() => {
    if (!trailIds || trailStop >= trailIds.length - 1) return
    if (lookingAway || trailHeld || !motion || !active) return
    const t = window.setTimeout(() => nextStopRef.current(), TRAIL_STEP_MS)
    return () => window.clearTimeout(t)
  }, [trailIds, trailStop, motion, active, trailHeld, lookingAway])

  function touchedFull() {
    landed.current = true
    setHintGone(true)
  }

  function leaveFloor() {
    setFocusFloor(null)
    if (!(tighten && selectedId !== null)) setStatus('Showing every floor.')
  }

  function togglePause() {
    if (reducedMotion) {
      setStatus('Motion stays off because your device asks for less motion.')
      return
    }
    setPaused((p) => {
      setStatus(p ? 'Motion on.' : 'Motion paused.')
      return !p
    })
  }

  function toggleColor(next?: ColorBy) {
    const value =
      next ?? (colorBy === 'category' ? 'level' : colorBy === 'level' ? 'gold' : 'category')
    // Gold keeps the kind filter: its key still lists kinds of business.
    const sameKeys = (value === 'level') === (colorBy === 'level')
    setColorBy(value)
    if (!sameKeys) setFilter(new Set())
    setStatus(
      value === 'level'
        ? 'Dots colored by role.'
        : value === 'gold'
          ? 'Dots colored gold.'
          : 'Dots colored by kind of business.'
    )
  }

  function toggleFilter(key: string) {
    setFilter((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      setStatus(next.size === 0 ? 'Showing every business.' : `Showing ${next.size} of the groups.`)
      return next
    })
  }

  function toggleList() {
    focusAfterSwap.current = true
    setMoreOpen(false)
    setListChosen((v) => !v)
    setStatus(listChosen ? 'Showing the map.' : 'Showing the list.')
  }

  function retryMap() {
    setChunkFailed(false)
    setContextLost(false)
    setListChosen(false)
    setCanvasKey((k) => k + 1)
  }

  function changeShortcuts(on: boolean) {
    setShortcutsOn(on)
    writeShortcutsOn(on)
    setStatus(on ? 'Letter shortcuts on.' : 'Letter shortcuts off.')
  }

  function closeKeys() {
    setKeysOpen(false)
    keysBtnRef.current?.focus()
  }

  /** Up, down and floor keys. False leaves the key to the browser. */
  function moveKey(key: string): boolean {
    const nav = navRef.current
    if (!nav) return false
    const last = SILO_FLOORS.length - 1
    const goTo = (floor: number) => {
      if (floor < 0 || floor > last) return false
      if (floor !== focusFloor) pickFloor(floor)
      return true
    }
    if (key === 'ArrowUp') return nav.travel(-KEY_TRAVEL)
    if (key === 'ArrowDown') return nav.travel(KEY_TRAVEL)
    if (key === 'ArrowLeft') nav.turn(-KEY_TURN)
    else if (key === 'ArrowRight') nav.turn(KEY_TURN)
    else if (key === 'PageUp') return goTo((stringFloor ?? liveFloor) - 1)
    else if (key === 'PageDown') return goTo((stringFloor ?? liveFloor) + 1)
    else if (key === 'Home') return goTo(0)
    else if (key === 'End') return goTo(last)
    else return false
    return true
  }

  function onKeyDown(e: KeyboardEvent<HTMLElement>) {
    if (moreOpen || e.metaKey || e.ctrlKey || e.altKey) return
    const t = e.target as HTMLElement
    if (t.closest('input, textarea, select, [contenteditable="true"]')) return
    if (!t.closest('.ctx') && moveKey(e.key)) {
      e.preventDefault()
      return
    }
    if (e.key === 'Escape') {
      if (keysOpen) closeKeys()
      else if (string.peekId) closePeek()
      else if (activeTrail) endTrail()
      else if (tighten && selectedId) clearCard()
      else if (selectedId) selectBusiness(null)
      else if (selectedGap) setSelectedGap(null)
      else if (focusFloor !== null) pickFloor(focusFloor)
      else if (full) exitFull()
      return
    }
    if (!shortcutsOn) return
    const k = e.key.toLowerCase()
    if (k === 'y' && you) findMe()
    else if (k === 'c') toggleColor()
    else if (k === 't') toggleList()
    else if (k === 'w' && showScene) toggleWhole()
    else if (k === 'r' && showScene) recenter()
    else if ((k === '-' || k === '_') && showScene) navRef.current?.zoomStep(1)
    else if ((k === '=' || k === '+') && showScene) navRef.current?.zoomStep(-1)
    else if (k === 'p') togglePause()
    else if (e.key === '?') setKeysOpen((v) => !v)
    else return
    e.preventDefault()
  }

  // ── Stage content ──
  const showScene = wantMap && Scene !== null
  let listNote: string | null = null
  let listAction: ReactNode = null
  if (!showScene && support !== 'pending' && !(wantMap && !Scene)) {
    if (support === 'no-webgl') {
      listNote = "This device can't draw the map, so here is the same data as a list."
    } else if (support === 'low-power' && !mapAnyway) {
      listNote = 'We show the list first on this device to save battery.'
      listAction = (
        <button type="button" className="silo-retry" onClick={() => setMapAnyway(true)}>
          Show the Map Anyway
        </button>
      )
    } else if (contextLost || chunkFailed) {
      listNote = contextLost ? 'The map stopped drawing.' : "The map didn't load."
      listAction = (
        <button type="button" className="silo-retry" onClick={retryMap}>
          Try the Map Again
        </button>
      )
    } else if (listChosen) {
      listAction = (
        <button type="button" className="silo-retry" onClick={toggleList}>
          Back to the Map
        </button>
      )
    }
  }
  const showList = !showScene && support !== 'pending' && !(wantMap && !Scene)

  // ── The phone's Back (ticket 499) ──
  // One entry for as long as a string is lit in full screen, whichever string it
  // is. Cleared any other way, the entry goes too.
  const stringHoldsBack = full && showScene && stringModel !== null
  useEffect(() => {
    if (!isFullEntry() || droppingEntry.current) return
    if (stringHoldsBack && !isStringEntry()) pushEntry(STRING_ENTRY)
    else if (full && !stringHoldsBack && isStringEntry()) {
      droppingEntry.current = true
      window.history.back()
    }
  }, [full, stringHoldsBack])

  /** After a step back that stays in full screen. `ours` is the entry dropped above. */
  function onBack(ours: boolean) {
    keepViewInUrl(view)
    if (isStringEntry()) {
      // Forward onto a string that is gone.
      if (!stringHoldsBack) {
        droppingEntry.current = true
        window.history.back()
      }
    } else if (stringHoldsBack) {
      // Ours, and another string was picked before it landed.
      if (ours) pushEntry(STRING_ENTRY)
      else {
        setMoreOpen(false)
        clearString()
      }
    }
  }
  useEffect(() => {
    onBackRef.current = onBack
  })

  // The opening's steps. The title holds until the scene is up (or INTRO.waitMs
  // passes), plays for INTRO.endMs, and a cut-short opening fades out quickly.
  useEffect(() => {
    let next: IntroState | null = null
    let ms = 0
    if (intro === 'wait') {
      if (showList) [next, ms] = ['done', 0]
      else [next, ms] = ['play', showScene ? INTRO_DRAW_MS : INTRO.waitMs]
    } else if (intro === 'play') [next, ms] = ['done', INTRO.endMs]
    else if (intro === 'skip') [next, ms] = ['done', INTRO_SKIP_MS]
    if (!next) return
    const to = next
    const t = window.setTimeout(() => setIntro((v) => (v === intro ? to : v)), ms)
    return () => window.clearTimeout(t)
  }, [intro, showScene, showList])

  // The list collapses the track, which can leave the reader below the section.
  useEffect(() => {
    const section = sectionRef.current
    if (showList && section && section.getBoundingClientRect().top < 0) {
      section.scrollIntoView({ block: 'start', behavior: 'instant' })
    }
    // Full-screen scrolls inside the section, so the list opens at its top.
    if (showList && tighten && section) section.scrollTop = 0
  }, [showList, tighten])

  // The button that made the swap is gone by now. Runs after More hands focus back.
  useEffect(() => {
    if (!focusAfterSwap.current) return
    focusAfterSwap.current = false
    const to = showList ? document.getElementById('silo-list') : sectionRef.current
    to?.focus({ preventScroll: true })
  }, [showList])

  // Scrolling is silent otherwise. Waits for the reader to stop on a floor.
  useEffect(() => {
    if (saidFloor.current === liveFloor) return
    if (focusFloor !== null || selectedId !== null || selectedGap !== null) {
      saidFloor.current = liveFloor
      return
    }
    const t = window.setTimeout(() => {
      saidFloor.current = liveFloor
      setStatus(
        `Floor ${liveFloor + 1} of ${SILO_FLOORS.length}, ${SILO_FLOORS[liveFloor]!.short}.`
      )
    }, 400)
    return () => window.clearTimeout(t)
  }, [liveFloor, focusFloor, selectedId, selectedGap, setStatus])

  // The strip and the card are different elements, so a new one is measured.
  const onString = stringModel !== null
  useEffect(() => {
    const section = sectionRef.current
    const sheet = section?.querySelector<HTMLElement>('.ctx')
    if (!section || !sheet || showList) return
    const phone = window.matchMedia(PHONE_STAGE)
    const sideways = window.matchMedia(SIDEWAYS_STAGE)
    let last = ''
    const update = () => {
      const edge = window.innerHeight
      const top = sheet.getBoundingClientRect().top
      // The phone preview hides the sheet (ticket 248): nothing to lift over.
      const onEdge =
        sheet.offsetHeight > 0 &&
        top < edge &&
        section.getBoundingClientRect().bottom > edge - SHEET_EDGE_PX
      const lift = phone.matches && onEdge ? Math.round(edge - top) : 0
      const side = sideways.matches && onEdge ? sheet.offsetWidth : 0
      const rail = section.querySelector('.gauge ol')?.getBoundingClientRect()
      // Too little height for the two buttons one over the other (ticket 498).
      const short = tighten && phone.matches && !!rail && top - rail.bottom < TOOLS_PX
      const key = `${sheet.offsetHeight}:${lift}:${side}:${short}`
      if (key === last) return
      last = key
      section.toggleAttribute('data-short', short)
      writeSheetLift(section, sheet.offsetHeight, lift, side)
    }
    update()
    const resize = new ResizeObserver(update)
    resize.observe(sheet)
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      resize.disconnect()
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
      writeSheetLift(section, 0, 0)
    }
  }, [showList, full, onString, tighten])

  const trailView: Omit<SiloTrailView, 'onNext' | 'onEnd'> | null = useMemo(() => {
    if (!demo || !trailIds) return null
    const stops = trailStops(demo.businesses, trailIds)
    const s = stops[trailStop]
    const b = demo.businesses.find((x) => x.id === trailIds[trailStop])
    if (!s || !b) return null
    const fam = CATEGORY_FAMILIES[b.familyIndex] ?? CATEGORY_FAMILIES[FALLBACK_FAMILY_INDEX]!
    return { ...s, stop: trailStop, count: stops.length, color: fam.color }
  }, [demo, trailIds, trailStop])

  const currentFloor = showScene ? (stringFloor ?? liveFloor) : (focusFloor ?? selected?.floorIndex ?? null)
  const wholeLabel = canWhole
    ? string.whole
      ? 'Back to Stop'
      : 'Whole String'
    : wholeTower
      ? 'Go Inside'
      : 'Whole Tower'
  // The way back says so in words once the string is out of sight (ticket 498).
  const backToString = !!stringModel && !string.whole && stringAway
  const recenterLabel = backToString ? 'Back to String' : 'Recenter'
  const peek = string.peekId ? (byId.get(string.peekId) ?? null) : null
  const showIntro = intro !== 'done' && !showList
  const showHint =
    showScene &&
    intro === 'done' &&
    !hintGone &&
    !selected &&
    !selectedGap &&
    (tighten || focusFloor === null) &&
    !keysOpen &&
    !moreOpen

  return (
    <>
      <div
        className="silo-track"
        data-mode={showList ? 'list' : 'map'}
        data-full={full ? '' : undefined}
        data-tight={tighten ? '' : undefined}
        data-open={stringModel && string.open ? '' : undefined}
        data-string={stringModel?.kind}
        data-whole={stringModel && string.whole ? '' : undefined}
        style={stringModel ? ({ '--string': stringModel.color } as CSSProperties) : undefined}
      >
        {!showList && (
          <a className="silo-skip" href="#silo-after">
            Skip Past the Map
          </a>
        )}
        {!showList && (
          <button type="button" className="silo-skip" onClick={toggleList}>
            Explore as a List
          </button>
        )}
        <section
          ref={sectionRef}
          className={`silo${moreOpen ? ' more-open' : ''}${showIntro ? ` intro-${intro}` : ''}`}
          aria-labelledby="silo-title"
          role={full ? 'dialog' : undefined}
          aria-modal={full ? true : undefined}
          tabIndex={-1}
          onKeyDown={onKeyDown}
          onPointerDown={full ? touchedFull : undefined}
        >
          {showList ? (
            <SiloList businesses={businesses} cities={cities} note={listNote} action={listAction} />
          ) : (
            <div className="silo-stage">
              {showScene && Scene && (
                <SceneBoundary key={canvasKey} onError={() => setChunkFailed(true)}>
                  <Scene
                    businesses={businesses}
                    placed={placed}
                    colorBy={colorBy}
                    visible={visible}
                    selectedId={selectedId}
                    hoveredId={hoveredId}
                    focusFloor={focusFloor}
                    motion={motion}
                    reducedMotion={reducedMotion}
                    active={active}
                    gaps={gaps}
                    selectedGap={selectedGap}
                    onSelect={tapOnMap}
                    onSelectGap={selectGap}
                    onPickFloor={pickFloor}
                    onFloorChange={changeLiveFloor}
                    onLeaveFloor={leaveFloor}
                    onLeaveStop={leaveStop}
                    onStringAway={setStringAway}
                    navRef={navRef}
                    onHover={setHoveredId}
                    onContextLost={() => setContextLost(true)}
                    hoverTagRef={hoverTagRef}
                    youTagRef={youTagRef}
                    onWholeTowerChange={setWholeTower}
                    onZoomChange={setZoom}
                    intro={intro === 'wait' || intro === 'play'}
                    preview={compact && !full}
                    full={full}
                    arrivals={arriving}
                    drawYouId={focusYou ? (youTarget?.id ?? null) : null}
                    supply={demo?.supply}
                    trail={activeTrail}
                    onRecenter={() => setStatus('Back to the starting view.')}
                    shape={shape}
                    labelsRef={labelsRef}
                    gapLabelsRef={gapLabelsRef}
                    tighten={tighten}
                    string={sceneString}
                    projectRef={projectRef}
                  />
                </SceneBoundary>
              )}
              {showScene && (
                <div
                  className="silo-labels"
                  aria-hidden="true"
                  hidden={!!stringModel && string.whole}
                >
                  <div ref={labelsRef}>
                    {Array.from({ length: LABEL_POOL }, (_, i) => (
                      <div key={i} className="silo-lbl">
                        <span className="dot" />
                        <span>
                          <b />
                          <small />
                        </span>
                      </div>
                    ))}
                  </div>
                  <div ref={gapLabelsRef}>
                    {gaps.map((g) => (
                      <div key={`${g.familyIndex}:${g.floorIndex}`} className="silo-lbl gap">
                        <span className="ic">
                          <FloorIcon floor={g.floorIndex} />
                        </span>
                        <span>
                          <b>No {SILO_FLOORS[g.floorIndex]!.short.toLowerCase()} yet</b>
                          <small>{CATEGORY_FAMILIES[g.familyIndex]?.name}</small>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {showScene && stringModel && string.whole && (
                <StringChips
                  stops={stringPath}
                  model={stringModel}
                  businesses={byId}
                  projectRef={projectRef}
                  onGo={(id) => goStop(id, 'side')}
                />
              )}
              <div
                ref={hoverTagRef}
                className={`silo-tag${stringModel && string.whole ? ' ps-off' : ''}`}
                hidden
                aria-hidden="true"
              >
                {hovered ? businessDisplayName(hovered) : ''}
              </div>
              <div ref={youTagRef} className="silo-tag is-you" hidden aria-hidden="true">
                You
              </div>
            </div>
          )}

          {showIntro && (
            // Decoration: the same title, figure and button are in the HUD and
            // the page's h1, so this layer is hidden from readers and tabbing.
            <div className="silo-intro" aria-hidden="true" inert>
              <p className="silo-intro-kicker">The Collective</p>
              {/* Demo (ticket 249): the real total would sit oddly over a sample
                  map, so the opening names the sample instead. */}
              <p className="silo-intro-line">{demo ? DEMO_INTRO_LINE : headline}</p>
              {demo && (
                <p className="silo-intro-sample">
                  This preview uses {SAMPLE_BADGE.toLowerCase()}. {SAMPLE_NOTE}
                </p>
              )}
              {cta && <div className="silo-intro-cta">{cta}</div>}
            </div>
          )}

          {showHint && (
            <p className="silo-hint">
              {!full
                ? 'Keep scrolling to see every floor'
                : tighten
                  ? 'Tap a Business to Follow Its String'
                  : 'Swipe to ride and turn. Two fingers to look up or down.'}
            </p>
          )}

          {/* Phone only (silo.css): the preview opens full-screen. */}
          {showScene && !full && (
            <button ref={enterBtnRef} type="button" className="silo-enter" onClick={enterFull}>
              Enter The Collective
            </button>
          )}

          <div className="hud-bg" aria-hidden="true" />

          <div className="dock" role="toolbar" aria-label="Map controls">
            <div className="tools">
              {you && (
                <button type="button" className="find" aria-label="Find Me" onClick={findMe}>
                  <svg viewBox="0 0 20 20" aria-hidden="true">
                    <circle cx="10" cy="7" r="3" />
                    <path d="M4 17c1-3.5 3.4-5 6-5s5 1.5 6 5" />
                  </svg>
                  <span className="lbl">Find Me</span>
                </button>
              )}
              {demo && showScene && (
                <button
                  ref={dollarBtnRef}
                  type="button"
                  className="dollar"
                  aria-label={TRAIL_TITLE}
                  aria-pressed={!!activeTrail}
                  title={TRAIL_TITLE}
                  onClick={activeTrail ? endTrail : startTrail}
                >
                  <svg viewBox="0 0 20 20" aria-hidden="true">
                    <circle cx="10" cy="10" r="7.5" />
                    <path d="M12.6 7.3c-.5-.9-1.5-1.3-2.6-1.3-1.5 0-2.6.8-2.6 2s1.1 1.7 2.6 2 2.6.8 2.6 2-1.1 2-2.6 2c-1.1 0-2.1-.4-2.6-1.3M10 4.5V6M10 14v1.5" />
                  </svg>
                  <span className="lbl">{TRAIL_TITLE}</span>
                </button>
              )}
              {showScene && (
                <>
                  <button
                    type="button"
                    className="zoom"
                    aria-label="Move Closer"
                    title="Move Closer (+)"
                    disabled={zoom <= ZOOM.min}
                    onClick={() => navRef.current?.zoomStep(-1)}
                  >
                    <span aria-hidden="true">+</span>
                  </button>
                  <button
                    type="button"
                    className="tower"
                    aria-pressed={canWhole ? string.whole : wholeTower}
                    aria-label={wholeLabel}
                    title={`${wholeLabel} (W)`}
                    onClick={toggleWhole}
                  >
                    <svg viewBox="0 0 20 20" aria-hidden="true">
                      <ellipse cx="10" cy="4" rx="6" ry="2" />
                      <ellipse cx="10" cy="10" rx="6" ry="2" />
                      <ellipse cx="10" cy="16" rx="6" ry="2" />
                    </svg>
                    <span className="lbl">{wholeLabel}</span>
                  </button>
                  <button
                    type="button"
                    className="zoom"
                    aria-label="Move Farther"
                    title="Move Farther (−)"
                    disabled={zoom >= 1}
                    onClick={() => navRef.current?.zoomStep(1)}
                  >
                    <span aria-hidden="true">−</span>
                  </button>
                  <button
                    type="button"
                    className="recenter"
                    data-away={backToString ? '' : undefined}
                    aria-label={recenterLabel}
                    title={`${recenterLabel} (R)`}
                    onClick={recenter}
                  >
                    <svg viewBox="0 0 20 20" aria-hidden="true">
                      <circle cx="10" cy="10" r="5.5" />
                      <path d="M10 1.5v4M10 14.5v4M1.5 10h4M14.5 10h4" />
                    </svg>
                    <span className="lbl">{recenterLabel}</span>
                  </button>
                </>
              )}
            </div>
            <button
              ref={moreBtnRef}
              type="button"
              aria-haspopup="dialog"
              aria-expanded={moreOpen}
              onClick={() => setMoreOpen(true)}
            >
              More
            </button>
            <button
              ref={keysBtnRef}
              type="button"
              className="keys"
              aria-expanded={keysOpen}
              aria-controls="silo-keymap"
              aria-label="Keyboard keys"
              onClick={() => setKeysOpen((v) => !v)}
            >
              ?
            </button>
            {full && (
              <button
                type="button"
                className="close"
                aria-label={tighten ? 'Exit Full Screen' : 'Close Full Screen'}
                onClick={exitFull}
              >
                {tighten ? (
                  'Exit'
                ) : (
                  <svg viewBox="0 0 20 20" aria-hidden="true">
                    <path d="M5 5l10 10M15 5L5 15" />
                  </svg>
                )}
              </button>
            )}
          </div>

          {keysOpen && (
            <SiloKeyMap
              shortcutsOn={shortcutsOn}
              onShortcutsChange={changeShortcuts}
              hasYou={!!you}
              onString={canWhole}
            />
          )}

          {tighten && full && (
            <ViewBar
              view={view}
              onView={switchView}
              links={linkedCount}
              figures={
                totalSpentCents === null || receiptCount === null
                  ? KPIS_HELD_LINE
                  : `${formatDollars(totalSpentCents)} spent. ${receiptCount.toLocaleString('en-US')} receipts.`
              }
            />
          )}

          <div className="hud">
            <div className="brand">
              <h2 id="silo-title">
                <GoldBrandMark className="brand-mark" />
                The Collective
                <span className="beta">Beta</span>
              </h2>
              <p>
                Every business on the list, floor by floor. A line means a member shopped there.
              </p>
              <div className="silo-view">
                <div className="switch" role="group" aria-label="Map data">
                  <button
                    type="button"
                    aria-pressed={view === 'demo'}
                    onClick={() => switchView('demo')}
                  >
                    Demo
                  </button>
                  <button
                    type="button"
                    aria-pressed={view === 'live'}
                    onClick={() => switchView('live')}
                  >
                    Live
                  </button>
                </div>
                {demo && (
                  <div className="sample">
                    <b>{SAMPLE_BADGE}</b>
                    <span>{SAMPLE_NOTE}</span>
                  </div>
                )}
              </div>
              {cta && <div className="brand-cta">{cta}</div>}
            </div>

            <dl className="kpis">
              {totalSpentCents !== null && receiptCount !== null && (
                <>
                  <div className="kpi">
                    <dt>Spent</dt>
                    <dd>{formatDollars(totalSpentCents)}</dd>
                  </div>
                  <div className="kpi">
                    <dt>Receipts</dt>
                    <dd>{receiptCount.toLocaleString('en-US')}</dd>
                  </div>
                </>
              )}
              <div className="kpi">
                <dt>Links</dt>
                <dd>{linkedCount.toLocaleString('en-US')}</dd>
              </div>
              {(totalSpentCents === null || receiptCount === null) && (
                <div className="kpi kpi-held">
                  <dt className="sr-only">Spent and Receipts</dt>
                  <dd>{KPIS_HELD_LINE}</dd>
                </div>
              )}
            </dl>

            <SiloGauge
              floors={floors}
              counts={counts}
              gaps={gapCounts}
              currentFloor={currentFloor}
              youFloors={youFloors}
              onPick={pickFloor}
              string={
                stringModel && {
                  counts: SILO_FLOORS.map((_, i) =>
                    i === 0
                      ? Math.min(1, stringModel.crowd.size)
                      : (stringModel.floors.get(i)?.length ?? 0)
                  ),
                  pickFloor: byId.get(stringModel.pickId)?.floorIndex ?? 0,
                }
              }
            />

            <SiloLegend
              colorBy={colorBy}
              active={filter}
              onToggle={toggleFilter}
              onColorBy={toggleColor}
              hasGaps={gaps.length > 0}
            />

            <SiloTicker items={ticker} />
          </div>

          {stringModel ? (
            <StringStrip
              model={stringModel}
              memo={string.memo}
              stopId={stopId}
              businesses={byId}
              liveFloor={stringFloor ?? liveFloor}
              whole={string.whole}
              open={string.open}
              peek={peek}
              trail={
                trailView && {
                  stop: trailView.stop,
                  count: trailView.count,
                  text: trailView.text,
                  note: TRAIL_NOTE,
                  onAgain: startTrail,
                }
              }
              details={
                string.atCrowd ? (
                  <p>Shoppers show as one group, never as one person.</p>
                ) : (
                  selected && <BusinessDetails business={selected} link={stringModel.size > 1} />
                )
              }
              href={selected?.href ?? null}
              onGo={goStop}
              onOpen={() => setString((s) => ({ ...s, open: !s.open }))}
              onPeekFollow={() => selectBusiness(peek)}
              onPeekClose={closePeek}
              onClear={clearString}
            />
          ) : (
          <SiloCard
            selected={selected}
            selectedGap={selectedGap}
            focusFloor={focusFloor === null ? null : (floors[focusFloor] ?? null)}
            liveFloor={liveFloor}
            floorCount={focusFloor === null ? 0 : (counts[focusFloor] ?? 0)}
            you={you}
            totalSpentCents={totalSpentCents}
            onClear={clearCard}
            trail={trailView && { ...trailView, onNext: nextStop, onEnd: endTrail }}
            legend={
              <SiloLegend
                className="legend-in-card"
                colorBy={colorBy}
                active={filter}
                onToggle={toggleFilter}
                onColorBy={toggleColor}
                hasGaps={gaps.length > 0}
              />
            }
          />
          )}

          <SiloMore open={moreOpen} onClose={() => setMoreOpen(false)} returnFocusRef={moreBtnRef}>
            <SiloLegend
              className="legend-in-more"
              colorBy={colorBy}
              active={filter}
              onToggle={toggleFilter}
              onColorBy={toggleColor}
              hasGaps={gaps.length > 0}
            />
            <div className="more-group">
              <h4>Motion</h4>
              <div className="more-row">
                <button
                  type="button"
                  className="more-option"
                  aria-pressed={reducedMotion || paused}
                  onClick={togglePause}
                >
                  {reducedMotion ? 'Motion Is Off' : 'Pause Motion'}
                </button>
              </div>
            </div>
            <div className="more-group">
              <h4>View</h4>
              <div className="more-row">
                <button
                  type="button"
                  className="more-option"
                  aria-pressed={showList}
                  onClick={toggleList}
                >
                  Explore as a List
                </button>
              </div>
            </div>
            <div className="more-group more-keys">
              <h4>Keys</h4>
              <ShortcutsToggle on={shortcutsOn} onChange={changeShortcuts} />
            </div>
            {openReport && (
              <div className="more-group more-report">
                <h4>Feedback</h4>
                <div className="more-row">
                  <button
                    type="button"
                    className="more-option"
                    onClick={() => {
                      setMoreOpen(false)
                      // After More hands focus back to its button, so the
                      // dialog's own focus lands last.
                      requestAnimationFrame(() => openReport(moreBtnRef.current))
                    }}
                  >
                    Report a Problem
                  </button>
                </div>
              </div>
            )}
            {steps && (
              <div className="more-group more-steps">
                <h4>How It Works</h4>
                {steps}
              </div>
            )}
            <div className="more-group">
              <h4>How We Count</h4>
              <p>
                Every published business is on the map. A line appears once a business has one
                counted receipt. Its dollar total waits until {AGGREGATE_MIN_CONTRIBUTORS} different
                people have one there, so no total is one shopper&apos;s spending. We only count the
                first stop: a shopper&apos;s receipt at a business on the list. The floors below say
                &quot;Not tracked yet&quot; until we can count them honestly.{' '}
                <Link href="/flow-map/methodology">Read the method</Link>
              </p>
            </div>
          </SiloMore>

          <p className="sr-only" role="status" aria-live="polite">
            {status}
          </p>
        </section>
      </div>
      <span id="silo-after" className="silo-after" tabIndex={-1} />
    </>
  )
}

function familyKey(b: SiloBusiness): string {
  return (CATEGORY_FAMILIES[b.familyIndex] ?? CATEGORY_FAMILIES[FALLBACK_FAMILY_INDEX]!).key
}
