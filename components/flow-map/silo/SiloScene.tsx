'use client'

/**
 * The Collective scene (tickets 167, 171 and 246). The Glass Tower: one lit
 * glass tower with a glass plate per floor, each category family in its own
 * wedge, spiralling down to a glowing core. You sit inside it, surrounded, and
 * can back all the way out to see the whole tower. Loaded on its own chunk by
 * SiloExperience, only on /flow-map and only after the HTML is on screen.
 *
 * Every published business is drawn. Links only appear for businesses with
 * enough counted receipts behind them. Shoppers are one group: a ring and a
 * glow per family on the top floor, never a dot per person.
 *
 * Everything the reader needs is also in the HUD and the list, so the canvas
 * is aria-hidden. The scene draws only while it's on screen and the tab is
 * visible; with motion off it draws on demand, once per change.
 */

import { createContext, useContext, useEffect, useMemo, useRef, type RefObject } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'

import {
  CATEGORY_FAMILIES,
  CLUSTER_WIDE,
  DOT_LIFT,
  FALLBACK_FAMILY_INDEX,
  GOLD,
  GOLD_BRIGHT,
  LABEL_KEEP,
  LEVEL_COLORS,
  ORBIT,
  ORBIT_KEYS,
  SILO_FLOORS,
  businessDisplayName,
  busiestFamily,
  clusterRadius,
  clusterSpacing,
  colorForBusiness,
  crowdAnchor,
  focusFrame,
  headingTo,
  linkControlPoints,
  orbitForScroll,
  orbitPose,
  overlaps,
  pickLabels,
  pulseProgress,
  pulseSchedule,
  scrollForFloor,
  trackProgress,
  floorForHeight,
  smoothDamp,
  clampLabelPos,
  slideClear,
  snapLabelPos,
  wedgeAngle,
  wedgePoint,
  wrapAngle,
  ZOOM,
  floorGap,
  fogForZoom,
  shellBottom,
  shellTop,
  stepZoom,
  INTRO,
  PINCH,
  PREVIEW_SPIN,
  SWIPE,
  RECENTER,
  pinchZoom,
  RIDE,
  clampPitch,
  lookTurn,
  rideCoast,
  rideHeight,
  rideOrbit,
  swipeTravel,
  swipeTurnRate,
  zoomAmount,
  zoomOrbit,
  type SiloShape,
  type ColorBy,
  type LabelBox,
  type LabelCandidate,
  type Orbit,
  type PlacedBusiness,
  type Point3,
  type SiloBusiness,
  type SiloGap,
} from '@/lib/spend/silo-layout'
import { demoArrivalAt, type DemoSupplyLink } from '@/lib/spend/collective-demo'
import {
  isChainLink,
  spotlightFor,
  stringCrowd,
  trailSpotlight,
  type Spotlight,
} from '@/lib/spend/silo-spotlight'
import {
  frameStop,
  frameWhole,
  headingAt,
  outOfClear,
  stopNear,
  type Clear,
} from '@/lib/spend/silo-frame'
import { YOUR_LINE_DRAW, yourLineDrawAt } from '@/lib/spend/your-line'
import { clearArea } from './clear-area'
import { FLOOR_ICON_PATHS } from './floor-icons'
import { strandSeed, type StrandSpec } from './strand-geometry'
import { StrandSet, type StrandRole } from './strands'
import type { Project } from './SiloString'
import { SkyNetworkView } from './sky-network-view'

const BG_HEX = '#0a0907'
const BG = new THREE.Color(BG_HEX)
/**
 * The clear for the bloom composer. Its render pass clears the linear target
 * with the screen-space value, which lifts the black to a brown, so this one
 * is taken down once more to land on BG after the output pass.
 */
const BG_FOR_COMPOSER = BG.clone().convertSRGBToLinear()
const DRAG_THRESHOLD_PX = 5
/** Enough steps that a long link reads as one smooth curve, not a chain. */
const LINK_SEGMENTS = 64
/** A line off the pick's chain (ticket 329): still there, but out of the way. */
const SPOTLIGHT_DIM = 0.05

/** Every linked business under the total bar draws at this one size (ticket 250). */
const LINKED_UNCOUNTED_SIZE = 0.55
const ATLAS_CELLS = 8
const CELL = 128
const GAP_HEX = '#ff8ccf'
/** A gap square's size in scene units. */
const GAP_SIZE = 4.6
/** Floor plate tints, Shoppers first: light gold at the top, warmer lower down. */
const PLATE_TINTS = ['#ffe9b8', '#ffd867', '#e9c27a', '#d9a866', '#c99560'] as const
/** Ticket 494: the Shops floor joins the others, so gold is kept for what matters. */
const COOL_PLATE_TINTS = ['#ffe9b8', '#c4a065', '#e9c27a', '#d9a866', '#c99560'] as const
/** Ticket 498: the trail is brand gold, a little lifted, never the hot yellow. */
const TRAIL_LIFT = 1.3
/** A line at rest. Cooler lines don't add up where they cross, so each one starts a little higher. */
const REST_LINK = { today: 0.2, cool: 0.3 } as const
const REST_SUPPLY = { today: 0.13, cool: 0.2 } as const
/**
 * Ticket 495: how much of its own light everything but the lines keeps (the
 * glass, rings, core and shopper glow), at rest and while a string is lit.
 */
const QUIET = { rest: 0.75, string: 0.32 } as const
/** Lines on the string, and off it. */
const STRING_LINE = { on: 0.95, link: 0.05, supply: 0.03 } as const
/** Ticket 496: a string's dot takes a tap this far past its edge, and never less than this, in px. */
const STRING_TAP = { pad: 12, min: 24 } as const
/** Dots off the string: how far to the background, and their share of their size. */
const OFF_STRING = { fade: 0.88, size: 0.4 } as const

/** The tightened Collective (tickets 494 to 498, FEATURE_COLLECTIVE_TIGHTEN). Off, the scene is unchanged. */
const Tighten = createContext(false)

/** What the keys can do to the camera. */
export interface SiloNav {
  /** Moves down (+) or up (-) the silo. False at either end. */
  travel: (dt: number) => boolean
  /** Turns the map, in radians. */
  turn: (dAz: number) => void
  /** Backs out to the whole tower, or back inside. No argument toggles. */
  wholeTower: (on?: boolean) => void
  /** One step out (+1) toward the whole tower, or in (-1). */
  zoomStep: (dir: 1 | -1) => void
  /** Back to the opening view at the current level, with nothing picked (ticket 247). */
  recenter: () => void
}

/** Ticket 497: the string being followed, and the stop to show. */
export interface SceneString {
  spot: Spotlight
  /** Businesses whose Shoppers line is on the string. */
  crowd: ReadonlySet<string>
  /** One way through it, top to bottom, that passes through the stop. */
  path: readonly Point3[]
  /** Every stop on it, for Whole String. */
  points: readonly Point3[]
  /** The stop, and the ones just above and below it. */
  at: Point3
  near: readonly Point3[]
  nearIds: readonly string[]
  floor: number
  whole: boolean
  /** Goes up by one each time the camera should frame the stop or the string. */
  cue: number
}

export interface SiloSceneProps {
  /** The tower's sizes (ticket 246). */
  shape: SiloShape
  businesses: readonly SiloBusiness[]
  placed: ReadonlyMap<string, PlacedBusiness>
  colorBy: ColorBy
  /** Same order as `businesses`. False dims the node and hides its link. */
  visible: readonly boolean[]
  selectedId: string | null
  hoveredId: string | null
  focusFloor: number | null
  /** Ambient motion: hub turn and pulses. Off for reduced motion or Pause. */
  motion: boolean
  /** The reader asked for less motion: camera moves snap instead of glide. */
  reducedMotion?: boolean
  /** On screen and the tab is visible. Off means draw nothing new. */
  active: boolean
  /** A business id, or null when the reader clicks empty space. */
  onSelect: (id: string | null) => void
  /** The reader clicked a floor's ring. */
  onPickFloor?: (floor: number) => void
  /** The floor the camera is heading for, each time that changes. */
  onFloorChange?: (floor: number) => void
  /** The reader moved off the floor they picked. */
  onLeaveFloor?: () => void
  /** Ticket 496: the camera left the picked business, which stays lit. */
  onLeaveStop?: () => void
  /** Ticket 498: the view came to rest with the string out of sight, or back in it. */
  onStringAway?: (away: boolean) => void
  navRef?: RefObject<SiloNav | null>
  onHover: (id: string | null) => void
  onContextLost: () => void
  hoverTagRef: RefObject<HTMLDivElement | null>
  youTagRef: RefObject<HTMLDivElement | null>
  /** The view backed out to the whole tower (true) or came back inside. */
  onWholeTowerChange?: (on: boolean) => void
  /** How far out the camera is asked to be: 0 inside, 1 the whole tower. */
  onZoomChange?: (zoom: number) => void
  /** The opening plays: the camera glides in from the whole tower (ticket 247). */
  intro?: boolean
  /** A double-click on empty space recentered the view. */
  onRecenter?: () => void
  /**
   * Phone, in the page (ticket 248): the map takes no gestures and turns slowly
   * on its own, so the page always scrolls.
   */
  preview?: boolean
  /**
   * Phone full-screen (ticket 248): one finger swipes up and down the tower or
   * sideways to turn; two fingers pinch the zoom and look up or down. The page
   * never moves. The camera rides at eye height (ticket 270).
   */
  full?: boolean
  /**
   * Demo mode (ticket 249): a sample receipt arrives every few seconds, its
   * line growing from the family's crowd to the business. Off with the motion.
   */
  arrivals?: boolean
  /**
   * Ticket 298, See Your Line: the reader's own business from a `?you` link.
   * Its line draws in once from the Shoppers floor. Only the reader's own page
   * ever has one.
   */
  drawYouId?: string | null
  /**
   * Demo mode: businesses buying from businesses, drawn between floors. Some
   * cross families, like a cafe buying from a woodshop. Live has none yet.
   */
  supply?: readonly DemoSupplyLink[]
  /** Follow a Dollar: the trail's business ids, top first, and the stop on screen. */
  trail?: { ids: readonly string[]; stop: number } | null
  /** Wedges with no business on the list yet: a pink square each. */
  gaps: readonly SiloGap[]
  selectedGap: SiloGap | null
  onSelectGap?: (gap: SiloGap | null) => void
  /** Tickets 494 to 498, FEATURE_COLLECTIVE_TIGHTEN. Off, the scene draws as before. */
  tighten?: boolean
  string?: SceneString | null
  /** Where a place in the tower is on screen, for the names Whole String shows. */
  projectRef?: RefObject<Project | null>
  /** A pool of name labels, filled each frame with the nearest businesses. */
  labelsRef?: RefObject<HTMLDivElement | null>
  /** One label per gap, in `gaps` order. */
  gapLabelsRef?: RefObject<HTMLDivElement | null>
}

/** A small fixed-seed generator, so the sky is the same on every visit. */
function seededRandom(start: number): () => number {
  let seed = start
  return () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
}

/** Uniforms are written each frame, outside React's view of the memo. */
function setUniform(u: { value: number }, value: number) {
  u.value = value
}

/** Thins or thickens the scene fog, kept out of hook bodies. */
function setFog(scene: THREE.Scene, density: number) {
  if (scene.fog instanceof THREE.FogExp2) scene.fog.density = density
}

/** DOM writes for the HUD labels, kept out of hook bodies. */
function moveLabel(el: HTMLElement, slot: LabelSlot, l: number, t: number) {
  if (l === slot.l && t === slot.t) return
  slot.l = l
  slot.t = t
  el.style.transform = `translate3d(${l}px, ${t}px, 0)`
}

function toggleLabel(el: HTMLElement, slot: LabelSlot, on: boolean) {
  if (slot.on === on) return
  slot.on = on
  el.classList.toggle('on', on)
}

function fillLabel(el: HTMLElement, name: string, family: string, color: string) {
  const b = el.querySelector('b')
  const small = el.querySelector('small')
  const dot = el.querySelector<HTMLElement>('.dot')
  if (b) b.textContent = name
  if (small) small.textContent = family
  if (dot) dot.style.background = color
}

function isPhone(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia('(pointer: coarse), (max-width: 640px)').matches
}

export default function SiloScene(props: SiloSceneProps) {
  const { motion, active, onContextLost } = props
  const phone = useMemo(() => isPhone(), [])
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  return (
    <Canvas
      aria-hidden="true"
      flat
      resize={{ scroll: false }}
      frameloop={motion && active ? 'always' : 'demand'}
      dpr={[1, phone ? 1.5 : 2]}
      camera={{ position: [0, 98, 30], fov: phone ? 72 : 62, near: 0.1, far: 1500 }}
      gl={{ antialias: true, powerPreference: 'low-power' }}
      onCreated={({ gl }) => {
        gl.setClearColor(BG, 1)
        gl.domElement.addEventListener('webglcontextlost', (e) => {
          e.preventDefault()
          // The renderer drops its own context after unmount, which isn't a failure.
          if (mounted.current) onContextLost()
        })
      }}
    >
      <fogExp2 attach="fog" args={[BG_HEX, props.shape.fogNear]} />
      <Tighten.Provider value={props.tighten ?? false}>
        <SceneContents {...props} phone={phone} />
      </Tighten.Provider>
    </Canvas>
  )
}

interface Shown {
  b: SiloBusiness
  p: PlacedBusiness
  /** Where its link starts: its family's shopper crowd. */
  from: Point3
  on: boolean
  /** Resting size in scene units. */
  size: number
}

interface Halo {
  floor: number
  center: Point3
  /** Ring radius in scene units. */
  radius: number
  familyIndex: number
}

type Inner = SiloSceneProps & { phone: boolean }

function SceneContents(props: Inner) {
  const { businesses, placed, visible, motion, active, phone, shape } = props
  const invalidate = useThree((s) => s.invalidate)
  const tight = useContext(Tighten)

  // Any prop change redraws once, even with the loop on demand.
  useEffect(() => {
    if (active) invalidate()
  })

  const textures = useTextures()
  // Written each frame by the camera rig, read by every glass and node shader.
  const glass = useMemo<Glass>(
    () => ({
      fog: { value: shape.fogNear },
      floor: { value: 0 },
      out: { value: 0 },
      time: { value: 0 },
      quiet: { value: tight ? QUIET.rest : 1 },
    }),
    [shape, tight]
  )

  const { shown, halos } = useMemo(() => {
    const rows = businesses
      .map((b, i) => ({
        b,
        p: placed.get(b.id),
        from: crowdAnchor(b.familyIndex, shape),
        on: visible[i] ?? true,
      }))
      .filter((x): x is { b: SiloBusiness; p: PlacedBusiness; from: Point3; on: boolean } => !!x.p)

    const counts = new Map<string, number>()
    for (const r of rows) {
      const key = `${r.b.familyIndex}:${r.b.floorIndex}`
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }

    // Businesses with a total showing grow with what was spent there. Linked
    // ones under the total bar all share one size (ticket 250), so a dot never
    // hints at one shopper's amount. The rest share a size small enough that a
    // busy wedge doesn't pile up.
    const max = Math.max(1, ...rows.filter((r) => r.b.figuresShown).map((r) => r.b.amountCents))
    const sized: Shown[] = rows.map((r) => {
      if (r.b.figuresShown) {
        return { ...r, size: 0.5 + 1.1 * Math.sqrt(r.b.amountCents / max) }
      }
      if (r.b.linked) return { ...r, size: LINKED_UNCOUNTED_SIZE }
      const n = counts.get(`${r.b.familyIndex}:${r.b.floorIndex}`) ?? 1
      const spacing = clusterSpacing(n, shape)
      return { ...r, size: THREE.MathUtils.clamp(spacing * 0.3, 0.32, 0.6) }
    })

    const rings: Halo[] = CATEGORY_FAMILIES.map((_, fi) => ({
      floor: 0,
      center: crowdAnchor(fi, shape),
      radius: shape.crowdR,
      familyIndex: fi,
    }))
    for (const [key, n] of counts) {
      const [fi, k] = key.split(':').map(Number) as [number, number]
      if (k === 0) continue
      rings.push({
        floor: k,
        center: wedgePoint(fi, k, 0, DOT_LIFT * 0.5, 0, shape),
        radius: clusterRadius(n, shape),
        familyIndex: fi,
      })
    }
    return { shown: sized, halos: rings }
  }, [businesses, placed, visible, shape])

  // Ticket 329: a pick lights its whole chain and dims the rest. Follow a
  // Dollar moves the pick stop by stop and has its own dimming, so it wins.
  // Ticket 495 dims around a trail the same way: its own stops are the string.
  const trailing = !!props.trail
  // Ticket 497 steps along one string, so the stop can move and the string stays.
  const trailIds = tight ? props.trail?.ids : undefined
  const string = props.string ?? null
  const stringSpot = string?.spot ?? null
  const stringCrowdIds = string?.crowd ?? null
  const spot = useMemo(
    () =>
      stringSpot
        ? stringSpot
        : trailIds
          ? trailSpotlight(trailIds)
          : trailing ? null : spotlightFor(props.selectedId, props.supply),
    [stringSpot, trailIds, trailing, props.selectedId, props.supply]
  )
  /** Ticket 495: whose Shoppers line lights. A trail draws its own. */
  const crowd = useMemo(
    () =>
      !tight || !spot
        ? null
        : trailing
          ? new Set<string>()
          : (stringCrowdIds ?? stringCrowd(spot, props.selectedId, businesses)),
    [tight, spot, trailing, stringCrowdIds, props.selectedId, businesses]
  )
  // Every line on a string is lit the same, so a step redraws none of them.
  const lineId = string ? null : props.selectedId
  const whole = !!string?.whole

  return (
    <>
      <Controls {...props} shown={shown} halos={halos} glass={glass} spot={spot} />
      <GlassTower glass={glass} shape={shape} />
      <Sky phone={phone} dot={textures.dot} shape={shape} glass={glass} motion={motion} />
      <Core glow={textures.glow} motion={motion} glass={glass} shape={shape} />
      <Halos
        shape={shape}
        halos={halos}
        colorBy={props.colorBy}
        focusFloor={tight && spot ? null : props.focusFloor}
        textures={textures}
        glass={glass}
      />
      <Links
        shown={shown}
        colorBy={props.colorBy}
        selectedId={lineId}
        spot={spot}
        crowd={crowd}
        whole={whole}
        time={glass.time}
      />
      {props.supply && props.supply.length > 0 && (
        <SupplyLinks
          shown={shown}
          supply={props.supply}
          colorBy={props.colorBy}
          selectedId={lineId}
          spot={spot}
          dimmed={trailing}
          whole={whole}
          time={glass.time}
        />
      )}
      {props.trail && props.trail.ids.length > 0 && (
        <TrailPath
          shown={shown}
          trail={props.trail}
          dot={textures.dot}
          motion={motion && active}
          time={glass.time}
        />
      )}
      <PendingLinks shown={shown} spot={spot} time={glass.time} />
      {motion && active && <Pulses shown={shown} spot={spot} dot={textures.dot} />}
      {props.arrivals && motion && active && !(tight && spot) && (
        <Arrivals shown={shown} dot={textures.dot} time={glass.time} />
      )}
      {props.drawYouId && (
        <YourLineDraw
          shown={shown}
          id={props.drawYouId}
          dot={textures.dot}
          running={motion && active}
          time={glass.time}
        />
      )}
      <Nodes {...props} shown={shown} spot={spot} textures={textures} glass={glass} />
      <Gaps
        shape={shape}
        gaps={props.gaps}
        selected={props.selectedGap}
        tex={tight ? textures.gapClear : textures.gap}
        ring={textures.ring}
        phone={phone}
        glass={glass}
      />
      <Marks
        shown={shown}
        selectedId={string?.floor === 0 ? null : props.selectedId}
        ring={textures.ring}
        pick={tight ? textures.pick : null}
      />
      <Tags {...props} shown={shown} spot={spot} />
      {!phone && <Bloom />}
    </>
  )
}

/** Uniforms shared by the glass, the core and the nodes. */
interface Glass {
  fog: { value: number }
  /** The floor the camera is on, as a fraction between floors. */
  floor: { value: number }
  /** 0 inside the tower, 1 at the whole-tower view. */
  out: { value: number }
  time: { value: number }
  /** The surroundings' share of their own light (ticket 495). 1 is today's. */
  quiet: { value: number }
}

/** A gap square's spot: the middle of its wedge, just above the plate. */
function gapPoint(g: SiloGap, shape: SiloShape): Point3 {
  return wedgePoint(g.familyIndex, g.floorIndex, 0, DOT_LIFT, 0, shape)
}

// ─── Textures ────────────────────────────────────────────────────────────────

interface Textures {
  glow: THREE.Texture
  dot: THREE.Texture
  ring: THREE.Texture
  atlas: THREE.Texture
  gap: THREE.Texture
  /** Ticket 495: the picked business's ring, and an easier gap square to find. */
  pick: THREE.Texture
  gapClear: THREE.Texture
}

function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (ctx) draw(ctx)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function radial(stops: readonly [number, number][], s: number) {
  return canvasTexture(s, s, (ctx) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
    for (const [at, a] of stops) g.addColorStop(at, `rgba(255,255,255,${a})`)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, s, s)
  })
}

/** One cell per floor icon: a dark disc, a white rim, the icon on top. */
function drawNode(ctx: CanvasRenderingContext2D, ox: number, paths: readonly string[]) {
  const s = CELL
  const c = s / 2
  ctx.save()
  ctx.translate(ox, 0)
  const g = ctx.createRadialGradient(c, c * 0.8, 0, c, c, s * 0.4)
  g.addColorStop(0, 'rgba(70,58,34,.96)')
  g.addColorStop(1, 'rgba(14,12,8,.96)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(c, c, s * 0.4, 0, Math.PI * 2)
  ctx.fill()
  ctx.shadowColor = 'rgba(255,255,255,.9)'
  ctx.shadowBlur = s * 0.06
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = s * 0.05
  ctx.beginPath()
  ctx.arc(c, c, s * 0.4, 0, Math.PI * 2)
  ctx.stroke()
  ctx.shadowBlur = 0
  ctx.translate(c - s * 0.2, c - s * 0.2)
  ctx.scale((s * 0.4) / 24, (s * 0.4) / 24)
  ctx.lineWidth = 2.1
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const d of paths) ctx.stroke(new Path2D(d))
  ctx.restore()
}

function useTextures(): Textures {
  const textures = useMemo<Textures>(
    () => ({
      glow: radial(
        [
          [0, 1],
          [0.18, 0.55],
          [0.45, 0.14],
          [1, 0],
        ],
        128
      ),
      dot: radial(
        [
          [0, 1],
          [0.35, 0.7],
          [1, 0],
        ],
        32
      ),
      ring: canvasTexture(128, 128, (ctx) => {
        const s = 128
        ctx.strokeStyle = '#fff'
        ctx.globalAlpha = 0.22
        ctx.lineWidth = 12
        ctx.beginPath()
        ctx.arc(s / 2, s / 2, s / 2 - 10, 0, Math.PI * 2)
        ctx.stroke()
        ctx.globalAlpha = 1
        ctx.lineWidth = 3.5
        ctx.beginPath()
        ctx.arc(s / 2, s / 2, s / 2 - 10, 0, Math.PI * 2)
        ctx.stroke()
      }),
      atlas: canvasTexture(CELL * ATLAS_CELLS, CELL, (ctx) => {
        FLOOR_ICON_PATHS.forEach((paths, i) => drawNode(ctx, i * CELL, paths))
      }),
      // Round 17's gap: a dashed pink square, a place with no business yet.
      gap: canvasTexture(128, 128, (ctx) => {
        ctx.fillStyle = 'rgba(255,140,207,.18)'
        ctx.fillRect(14, 14, 100, 100)
        ctx.setLineDash([13, 9])
        ctx.lineWidth = 6
        ctx.strokeStyle = GAP_HEX
        ctx.strokeRect(14, 14, 100, 100)
      }),
      // One clear ring on a dark one, so it reads on any line behind it.
      pick: canvasTexture(192, 192, (ctx) => {
        ctx.beginPath()
        ctx.arc(96, 96, 78, 0, Math.PI * 2)
        ctx.strokeStyle = 'rgba(10,9,7,.8)'
        ctx.lineWidth = 18
        ctx.stroke()
        ctx.strokeStyle = '#fff'
        ctx.lineWidth = 5.5
        ctx.stroke()
      }),
      gapClear: canvasTexture(128, 128, (ctx) => {
        ctx.fillStyle = 'rgba(255,140,207,.3)'
        ctx.fillRect(14, 14, 100, 100)
        ctx.setLineDash([16, 9])
        ctx.lineWidth = 11
        ctx.strokeStyle = GAP_HEX
        ctx.strokeRect(14, 14, 100, 100)
      }),
    }),
    []
  )
  // The rings and gap squares lie nearly flat to a camera on the floor. Without
  // anisotropic filtering their thin strokes shimmer at that angle as it moves.
  const gl = useThree((st) => st.gl)
  useEffect(() => {
    const most = Math.min(8, gl.capabilities.getMaxAnisotropy())
    for (const t of [textures.ring, textures.gap, textures.gapClear]) {
      if (t.anisotropy === most) continue
      t.anisotropy = most
      t.needsUpdate = true
    }
  }, [gl, textures])
  useEffect(
    () => () => {
      Object.values(textures).forEach((t) => t.dispose())
    },
    [textures]
  )
  return textures
}

// ─── Colors ──────────────────────────────────────────────────────────────────

function familyColor(fi: number): string {
  return (CATEGORY_FAMILIES[fi] ?? CATEGORY_FAMILIES[FALLBACK_FAMILY_INDEX]!).color
}

/** A floor ring's color: its family, its level, or plain gold. */
function haloColor(h: Halo, colorBy: ColorBy): string {
  if (colorBy === 'gold') return GOLD
  if (colorBy === 'level') {
    const key = SILO_FLOORS[h.floor]?.key
    return key && key !== 'shoppers' ? LEVEL_COLORS[key] : GOLD
  }
  return familyColor(h.familyIndex)
}

/** Where a link starts: the shopper crowd, in the same color system. */
function crowdColor(fi: number, colorBy: ColorBy): string {
  return colorBy === 'category' ? familyColor(fi) : GOLD
}

// ─── Camera and input ────────────────────────────────────────────────────────

interface Focus {
  kind: 'business' | 'floor' | 'gap'
  orbit: Orbit
}

interface Rig {
  /** Where along the silo the view is, 0 (top) to 1 (bottom). */
  t: number
  az: number
  el: number
  focus: Focus | null
  /** A view passed through on the way to the focus, so a step shows both stops (ticket 497). */
  via: { orbit: Orbit; left: number } | null
  /** Heading speed a drag leaves behind, in radians a second. */
  spin: number
  /** Track speed of a phone swipe, in track a second, for where it settles (ticket 248). */
  glide: number
  dragging: boolean
  /** Seconds to settle, from the last thing that moved the view. */
  ease: number
  /** Where the camera is now, on its way to the goal. */
  cur: Orbit
  vel: Orbit
  /** 0 is the view as picked, 1 the whole tower from outside (ticket 246). */
  zoom: number
  /** Phone full-screen look, 0 level, positive down (ticket 270). */
  pitch: number
}

const DRAG_TURN = 0.006
const DRAG_TILT = 0.0032
/** A drag that paused this long before release leaves no spin. */
const SPIN_STALE_MS = 80
/** Radians a second. Even a hard flick coasts under a quarter turn. */
const SPIN_MAX = 3
/** How far off a pick the track can go before scrolling lets go of it. */
const PICK_HOLD = 0.03
/** Zoom per pixel of trackpad pinch (a ctrl+wheel event). */
const PINCH_ZOOM = 0.01
/** How much further a phone backs out for the whole tower. */
const PHONE_TOWER_FAR = 0.75
/** And looks a little lower, so the core clears the hint above the sheet. */
const PHONE_TOWER_DROP = 18
/**
 * The zoomed view. A phone shows the tower in a short window above its sheet,
 * so it backs further out and looks a little lower.
 */
function zoomGoal(base: Orbit, zoom: number, phone: boolean, shape: SiloShape): Orbit {
  const o = zoomOrbit(base, zoom, shape)
  if (!phone || zoom <= 0) return o
  const z = Math.min(zoom, 1)
  return { ...o, R: o.R * (1 + PHONE_TOWER_FAR * z), y: o.y - PHONE_TOWER_DROP * z }
}

/** Seconds for the glide out to the whole tower and back. */
const WHOLE_TOWER_S = 0.8
/** Seconds for one zoom step, slow enough to read as a glide. */
const ZOOM_STEP_S = 0.45

/** Seconds for a step along the string, and how long of it looks at both stops. */
const STRING_STEP = { ease: 0.6, via: 0.55 } as const
/** How often the clear part of the screen is measured again, in frames. */
const CLEAR_EVERY = 20

/** Turns whichever view is live, so a close-up circles what it's looking at. */
function turn(r: Rig, dAz: number, dEl: number) {
  const o = r.focus?.orbit ?? r
  o.az += dAz
  o.el = THREE.MathUtils.clamp(o.el + dEl, ORBIT.minEl, ORBIT.maxEl)
}

/** The pinned stage and the track it rides in, for a canvas inside them. */
function trackParts(el: HTMLElement) {
  const stage = el.closest<HTMLElement>('.silo')
  const track = stage?.parentElement
  return stage && track ? { stage, track } : null
}

/** Seconds the string's stop is out of sight before the button says so. */
const AWAY_WAIT = 0.3

/** Where the page has the stage on its track. Null when the track is off. */
function trackT(el: HTMLElement): number | null {
  const parts = trackParts(el)
  if (!parts) return null
  return trackProgress(parts.track.getBoundingClientRect(), parts.stage.getBoundingClientRect())
}

/** Moves the page to `t` on the track. Instant, so it can't read as a user scroll. */
function seatTrack(el: HTMLElement, t: number) {
  const parts = trackParts(el)
  // Full-screen (ticket 248) locks the page, so the floor moves the camera only.
  if (!parts || parts.track.hasAttribute('data-full')) return
  const track = parts.track.getBoundingClientRect()
  const stage = parts.stage.getBoundingClientRect()
  const room = track.height - stage.height
  const hdr = parseFloat(getComputedStyle(parts.stage).getPropertyValue('--hdr')) || 0
  if (room < 1) {
    // No track, as with reduced motion: bring the stage on screen so its card shows.
    if (stage.top < hdr || stage.bottom > window.innerHeight) {
      window.scrollTo({ top: window.scrollY + stage.top - hdr, behavior: 'instant' })
    }
    return
  }
  window.scrollTo({ top: window.scrollY + track.top - hdr + t * room, behavior: 'instant' })
}

function focusOn(
  r: Rig,
  el: HTMLElement,
  kind: Focus['kind'],
  p: Point3,
  floor: number | undefined,
  shape: SiloShape
) {
  if (floor !== undefined) {
    r.t = scrollForFloor(floor, shape)
    seatTrack(el, r.t)
  }
  r.focus = { kind, orbit: focusFrame(p, kind, shape) }
  r.zoom = 0
  r.spin = 0
  r.ease = ORBIT.jumpS
}

/** Back to the floor view, keeping the heading so nothing swings round. */
function clearFocus(r: Rig) {
  if (!r.focus) return
  r.az = r.focus.orbit.az
  r.focus = null
  r.ease = ORBIT.jumpS
}

const samePoint = (a: Point3, b: Point3) =>
  Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 0.01

const v3 = (p: Point3) => new THREE.Vector3(p.x, p.y, p.z)
const projected = new THREE.Vector3()
const worldTmp = new THREE.Vector3()

type Pick =
  | { kind: 'business'; id: string }
  | { kind: 'gap'; gap: SiloGap }
  | { kind: 'halo'; halo: Halo }
  | null

/**
 * Ticket 497: slides the picture so its middle sits in the middle of the clear
 * part of the screen, above the card and beside the floor list. True while it
 * is still sliding.
 */
function shiftView(
  l: { full?: boolean; phone: boolean; string?: SceneString | null; reducedMotion?: boolean },
  v: { c: Clear | null; x: number; y: number; frame: number },
  camera: THREE.PerspectiveCamera,
  canvas: HTMLElement,
  dt: number
): boolean {
  // The preview in the page keeps its own framing.
  if (l.phone && !l.full) {
    if (camera.view?.enabled) camera.clearViewOffset()
    v.c = null
    v.x = v.y = 0
    return false
  }
  if (!v.c || v.frame++ % CLEAR_EVERY === 0) v.c = clearArea(canvas)
  const { c } = v
  const on = l.full || l.string
  const gapX = (on ? c.W / 2 - c.cx : 0) - v.x
  const gapY = (on ? c.H / 2 - c.cy : 0) - v.y
  const still = Math.abs(gapX) < 0.3 && Math.abs(gapY) < 0.3
  const k = still || l.reducedMotion ? 1 : 1 - Math.exp(-6 * dt)
  v.x += gapX * k
  v.y += gapY * k
  const was = camera.view
  if (!was?.enabled && v.x === 0 && v.y === 0) return false
  if (
    !was?.enabled ||
    was.offsetX !== v.x ||
    was.offsetY !== v.y ||
    was.fullWidth !== c.W ||
    was.fullHeight !== c.H
  ) {
    camera.setViewOffset(c.W, c.H, v.x, v.y, c.W, c.H)
  }
  return !still
}

function Controls(
  props: Inner & {
    shown: readonly Shown[]
    halos: readonly Halo[]
    glass: Glass
    /** The lit string: its surroundings dim (ticket 495) and it holds (496). */
    spot: Spotlight | null
  }
) {
  const { camera, gl, invalidate, scene, size } = useThree()
  const rig = useRef<Rig>({
    t: 0,
    az: 0,
    el: ORBIT.el,
    focus: null,
    via: null,
    spin: 0,
    glide: 0,
    dragging: false,
    ease: ORBIT.easeS,
    cur: orbitForScroll(0, 0, ORBIT.el, props.shape),
    vel: { x: 0, y: 0, z: 0, az: 0, el: 0, R: 0 },
    zoom: 0,
    pitch: RIDE.pitch,
  })
  const outNow = useRef(false)
  const zoomNow = useRef(0)
  const awayNow = useRef(false)
  const awayFor = useRef(0)
  const pendingFloor = useRef<number | null>(null)
  const floorNow = useRef<number | null>(null)
  /** The stop the camera last framed, so the next one can show the way between them. */
  const lastStop = useRef<Point3 | null>(null)
  /** Where the picture's middle sits, and whether the reader has turned it by hand (ticket 497). */
  const view = useRef({ c: null as Clear | null, x: 0, y: 0, frame: 0, turned: false })
  const live = useRef(props)
  useEffect(() => {
    live.current = props
  })

  const { projectRef } = props
  useEffect(() => {
    if (!projectRef) return
    projectRef.current = (p) => {
      projected.set(p.x, p.y, p.z).project(camera)
      if (projected.z > 1 || projected.z < -1) return null
      const c = gl.domElement.getBoundingClientRect()
      return {
        x: c.left + ((projected.x + 1) / 2) * c.width,
        y: c.top + ((1 - projected.y) / 2) * c.height,
      }
    }
    return () => {
      projectRef.current = null
    }
  }, [projectRef, camera, gl])

  // First frame: start at the top of the silo, looking down.
  useEffect(() => {
    const { pos, look } = orbitPose(rig.current.cur)
    camera.position.set(pos.x, pos.y, pos.z)
    camera.lookAt(look.x, look.y, look.z)
  }, [camera])

  // A floor from the gauge: turn to its busiest wedge, so its dots are in frame.
  const { focusFloor, selectedId, placed } = props
  useEffect(() => {
    const r = rig.current
    if (focusFloor === null) {
      if (r.focus?.kind === 'floor') clearFocus(r)
      invalidate()
      return
    }
    const fromRing = pendingFloor.current === focusFloor
    pendingFloor.current = null
    if (fromRing) return
    const on = live.current.shown.filter((s) => s.on).map((s) => s.b)
    const family = busiestFamily(on, focusFloor)
    const { shape } = live.current
    clearFocus(r)
    r.zoom = 0
    r.t = scrollForFloor(focusFloor, shape)
    seatTrack(gl.domElement, r.t)
    r.el = family === null ? ORBIT.el : ORBIT.floorEl
    r.pitch = RIDE.pitch
    if (family !== null) r.az = headingTo(wedgePoint(family, focusFloor, 0, 0, 0, shape))
    r.spin = 0
    r.ease = ORBIT.jumpS
    invalidate()
  }, [focusFloor, gl, invalidate])

  // Entering phone full-screen glides down to eye height, looking across
  // (ticket 270). Leaving it rises back to the page view.
  const { full } = props
  useEffect(() => {
    const r = rig.current
    r.pitch = RIDE.pitch
    r.glide = 0
    r.ease = ORBIT.jumpS
    invalidate()
  }, [full, invalidate])

  // A business: move in close and look at it.
  useEffect(() => {
    const r = rig.current
    const p = selectedId ? placed.get(selectedId) : undefined
    if (!p) {
      if (r.focus?.kind === 'business') clearFocus(r)
      invalidate()
      return
    }
    // A string frames its own stops, below.
    if (live.current.string) return
    focusOn(
      r,
      gl.domElement,
      'business',
      p,
      live.current.businesses.find((b) => b.id === selectedId)?.floorIndex,
      live.current.shape
    )
    invalidate()
  }, [selectedId, placed, gl, invalidate])

  // Ticket 497: each cue frames a stop with the ones either side of it, or the
  // whole string, in the part of the screen the card leaves free. Turning the
  // phone frames it again.
  const cue = props.string?.cue ?? -1
  const sideways = size.width > size.height
  useEffect(() => {
    if (cue < 0) {
      lastStop.current = null
      return
    }
    // Two frames, so the strip has its height before the clear part is measured.
    let raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(() => {
        const { string: s, shape, phone, reducedMotion } = live.current
        if (!s) return
        const r = rig.current
        const el = gl.domElement
        const c = clearArea(el)
        const { fov } = camera as THREE.PerspectiveCamera
        r.t = scrollForFloor(s.floor, shape)
        seatTrack(el, r.t)
        const last = lastStop.current
        const from =
          last && !s.whole && !samePoint(last, s.at) && s.near.some((p) => samePoint(p, last))
            ? last
            : null
        lastStop.current = s.whole ? null : s.at
        const orbit = s.whole
          ? frameWhole(s.points, c, fov)
          : frameStop(s.at, s.near, c, fov, phone && from ? r.cur.az : null)
        r.focus = { kind: 'business', orbit }
        r.via = null
        if (from && !reducedMotion) {
          const mid = {
            x: (from.x + s.at.x) / 2,
            y: (from.y + s.at.y) / 2,
            z: (from.z + s.at.z) / 2,
          }
          const az = r.cur.az + wrapAngle(orbit.az - r.cur.az) / 2
          r.via = {
            orbit: { ...frameStop(mid, [from, s.at], c, fov, az), az },
            left: STRING_STEP.via,
          }
        }
        r.zoom = 0
        r.spin = 0
        r.glide = 0
        r.ease = s.whole || from ? STRING_STEP.ease : ORBIT.jumpS
        view.current.c = c
        invalidate()
      })
    })
    return () => cancelAnimationFrame(raf)
  }, [cue, sideways, camera, gl, invalidate])

  // A gap: frame its square from above, like a floor ring.
  const { selectedGap } = props
  useEffect(() => {
    const r = rig.current
    if (!selectedGap) {
      if (r.focus?.kind === 'gap') clearFocus(r)
      invalidate()
      return
    }
    const { shape } = live.current
    focusOn(r, gl.domElement, 'gap', gapPoint(selectedGap, shape), selectedGap.floorIndex, shape)
    invalidate()
  }, [selectedGap, gl, invalidate])

  useEffect(() => {
    const el = gl.domElement
    let down: {
      id: number
      x: number
      y: number
      lastX: number
      lastY: number
      /** When the last move landed, for the speed a drag leaves behind. */
      at: number
      mouse: boolean
      drag: boolean
      axis: 'x' | 'y' | null
      /** The swipe has gone far enough that its direction is final (ticket 268). */
      settled: boolean
      /** Where the swipe started, so a change of mind can undo the first stretch. */
      t0: number
      turned: { az: number }
      az0: number
    } | null = null
    let hovered: string | null = null
    // Full-screen (ticket 248): every finger on the map, for a two-finger pinch.
    const fingers = new Map<number, { x: number; y: number }>()
    let pinch: { gap: number; zoom: number; moving: boolean; midY: number } | null = null
    // A pinch ends one finger at a time. Until all are up, nothing is a tap.
    let pinched = false

    /** The pick holds through every move of the camera (ticket 496). */
    function stringOn(): boolean {
      return !!live.current.tighten && live.current.selectedId !== null
    }

    function fingerGap(): number {
      const [a, b] = [...fingers.values()]
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
    }

    function fingerMidY(): number {
      const [a, b] = [...fingers.values()]
      return a && b ? (a.y + b.y) / 2 : 0
    }

    function pickAt(clientX: number, clientY: number): Pick {
      const rect = el.getBoundingClientRect()
      const x = clientX - rect.left
      const y = clientY - rect.top
      const cam = camera as THREE.PerspectiveCamera
      const kpx = rect.height / 2 / Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2)
      // Screen point and pixel radius for a world point and world radius.
      const toScreen = (p: Point3, worldR: number) => {
        projected.set(p.x, p.y, p.z).project(cam)
        if (projected.z > 1 || projected.z < -1) return null
        const dist = Math.max(cam.position.distanceTo(worldTmp.set(p.x, p.y, p.z)), 0.1)
        return {
          d: Math.hypot(
            ((projected.x + 1) / 2) * rect.width - x,
            ((1 - projected.y) / 2) * rect.height - y
          ),
          r: (worldR * kpx) / dist,
        }
      }
      let best: Pick = null
      let bestD = Infinity
      // Around a string its own businesses come first, with more room for a
      // thumb, so a near miss doesn't jump off it (ticket 496).
      const string = stringOn() ? live.current.spot : null
      if (string) {
        for (const s of live.current.shown) {
          if (!s.on || !string.ids.has(s.b.id)) continue
          const sp = toScreen(s.p, s.size)
          if (sp && sp.d < Math.max(sp.r + STRING_TAP.pad, STRING_TAP.min) && sp.d < bestD) {
            bestD = sp.d
            best = { kind: 'business', id: s.b.id }
          }
        }
        if (best) return best
      }
      for (const s of live.current.shown) {
        if (!s.on) continue
        const sp = toScreen(s.p, s.size)
        if (sp && sp.d < Math.max(sp.r + 6, 12) && sp.d < bestD) {
          bestD = sp.d
          best = { kind: 'business', id: s.b.id }
        }
      }
      // Gaps and rings wait until the string is let go.
      if (best || string) return best
      for (const g of live.current.gaps) {
        const sp = toScreen(gapPoint(g, live.current.shape), GAP_SIZE / 2)
        if (sp && sp.d < Math.max(sp.r, 14) && sp.d < bestD) {
          bestD = sp.d
          best = { kind: 'gap', gap: g }
        }
      }
      if (best) return best
      for (const h of live.current.halos) {
        const sp = toScreen(h.center, haloReach(h))
        if (sp && sp.d < Math.max(sp.r, 18) && sp.d < bestD) {
          bestD = sp.d
          best = { kind: 'halo', halo: h }
        }
      }
      return best
    }

    function focusRing(h: Halo) {
      focusOn(rig.current, el, 'floor', h.center, h.floor, live.current.shape)
      const l = live.current
      if (l.selectedId) l.onSelect(null)
      if (l.focusFloor !== h.floor && l.onPickFloor) {
        pendingFloor.current = h.floor
        l.onPickFloor(h.floor)
      }
      invalidate()
    }

    function setHover(id: string | null) {
      if (id === hovered) return
      hovered = id
      live.current.onHover(id)
    }

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return
      const full = !!live.current.full && e.pointerType === 'touch'
      if (full) {
        fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
        if (fingers.size === 2) {
          // A second finger turns the drag into a pinch.
          pinch = { gap: fingerGap(), zoom: rig.current.zoom, moving: false, midY: fingerMidY() }
          pinched = true
          down = null
          rig.current.dragging = false
          rig.current.spin = 0
          rig.current.glide = 0
          el.setPointerCapture?.(e.pointerId)
          return
        }
        if (fingers.size > 2) return
      }
      const turned = rig.current.focus?.orbit ?? rig.current
      down = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        at: e.timeStamp,
        // A finger keeps one direction. In full-screen up and down travels the
        // floors; in the page it's the browser's own scroll.
        mouse: e.pointerType !== 'touch',
        drag: false,
        axis: null,
        settled: false,
        t0: rig.current.t,
        turned,
        az0: turned.az,
      }
      rig.current.spin = 0
      rig.current.glide = 0
      el.setPointerCapture?.(e.pointerId)
    }

    const onMove = (e: PointerEvent) => {
      if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pinch && fingers.size >= 2) {
        const r = rig.current
        // Two fingers moving together up or down look up or down (ticket 270).
        // Riding, the eye stays put and tips; on a pick, the close-up tilts.
        const midY = fingerMidY()
        const dLook = lookTurn(midY - pinch.midY, el.clientHeight)
        if (r.focus) turn(r, 0, dLook)
        else r.pitch = clampPitch(r.pitch + dLook)
        pinch.midY = midY
        r.ease = ORBIT.easeS
        const gap = fingerGap()
        if (pinch.moving || Math.abs(gap - pinch.gap) >= PINCH.startPx) {
          pinch.moving = true
          const next = pinchZoom(pinch.zoom, pinch.gap, gap)
          // Backing out leaves a close-up, as Move Farther does. On a string it
          // backs away from the stop instead (ticket 496).
          if (next > pinch.zoom && r.focus && !stringOn()) letGo()
          r.zoom = next
        }
        invalidate()
        return
      }
      if (down && e.pointerId === down.id) {
        if (!down.drag && Math.hypot(e.clientX - down.x, e.clientY - down.y) > DRAG_THRESHOLD_PX) {
          down.drag = true
          el.style.cursor = 'grabbing'
        }
        if (down.drag) {
          const r = rig.current
          // A swipe keeps one direction: sideways turns, up and down is the
          // browser's own page scroll, or in full-screen the floors. It waits
          // for a clear direction (ticket 268), and over its first stretch it
          // can still change its mind, because a thumb's swipe starts on an arc.
          // A change undoes the other direction and counts the whole move.
          if (!down.mouse && !down.settled) {
            const ax = e.clientX - down.x
            const ay = e.clientY - down.y
            const far = Math.hypot(ax, ay)
            if (far < SWIPE.lockPx) return
            const axis = Math.abs(ax) >= Math.abs(ay) ? 'x' : 'y'
            if (axis !== down.axis) {
              if (down.axis === 'x') down.turned.az = down.az0
              if (down.axis === 'y') r.t = down.t0
              r.spin = 0
              r.glide = 0
              down.axis = axis
              down.lastX = down.x
              down.lastY = down.y
            }
            if (far >= SWIPE.settlePx) down.settled = true
          }
          const dx = e.clientX - down.lastX
          const dy = e.clientY - down.lastY
          const secs = Math.max((e.timeStamp - down.at) / 1000, 0.001)
          if (down.mouse || down.axis === 'x') {
            const rate = down.mouse ? DRAG_TURN : swipeTurnRate(el.clientWidth, DRAG_TURN)
            const dAz = -dx * rate
            view.current.turned = true
            turn(r, dAz, down.mouse ? dy * DRAG_TILT : 0)
            r.dragging = true
            r.ease = ORBIT.easeS
            const max = down.mouse ? SPIN_MAX : SWIPE.spinMax
            r.spin = THREE.MathUtils.clamp(r.spin * 0.6 + (dAz / secs) * 0.4, -max, max)
          } else if (live.current.full) {
            const dT = swipeTravel(dy, el.clientHeight)
            if (travel(dT)) {
              r.dragging = true
              const max = SWIPE.glideMax
              r.glide = THREE.MathUtils.clamp(r.glide * 0.6 + (dT / secs) * 0.4, -max, max)
            } else r.glide = 0
          }
          down.at = e.timeStamp
          invalidate()
        }
        down.lastX = e.clientX
        down.lastY = e.clientY
        return
      }
      if (e.pointerType !== 'mouse') return
      const hit = pickAt(e.clientX, e.clientY)
      el.style.cursor = hit ? 'pointer' : ''
      setHover(hit?.kind === 'business' ? hit.id : null)
    }

    const onUp = (e: PointerEvent) => {
      if (fingers.delete(e.pointerId)) {
        if (fingers.size < 2) pinch = null
        if (pinched) {
          if (fingers.size === 0) pinched = false
          el.releasePointerCapture?.(e.pointerId)
          return
        }
      }
      if (!down || e.pointerId !== down.id) return
      const wasDrag = down.drag
      const r = rig.current
      const l = live.current
      if (l.reducedMotion || e.timeStamp - down.at > SPIN_STALE_MS) {
        r.spin = 0
        r.glide = 0
      }
      // A phone swipe up or down glides on and stops where it stops; it never
      // pulls to a floor (ticket 270). The frame loop carries the glide.
      if (!(wasDrag && l.full && down.axis === 'y' && !r.focus)) r.glide = 0
      r.dragging = false
      down = null
      el.releasePointerCapture?.(e.pointerId)
      el.style.cursor = ''
      invalidate()
      if (wasDrag) return
      const hit = pickAt(e.clientX, e.clientY)
      if (hit?.kind === 'business') {
        // The same dot again lets it go (ticket 329): the chain dims back and
        // the camera is free, like a tap on empty space.
        l.onSelect(hit.id === l.selectedId ? null : hit.id)
      } else if (stringOn()) {
        // Empty space keeps the string (ticket 496).
      } else if (hit?.kind === 'gap') l.onSelectGap?.(hit.gap)
      else if (hit?.kind === 'halo') focusRing(hit.halo)
      else {
        l.onSelect(null)
        l.onSelectGap?.(null)
      }
    }

    const onCancel = (e: PointerEvent) => {
      fingers.delete(e.pointerId)
      if (fingers.size < 2) pinch = null
      if (fingers.size === 0) pinched = false
      down = null
      rig.current.dragging = false
      rig.current.spin = 0
      rig.current.glide = 0
      el.style.cursor = ''
    }

    const onLeave = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && !down) {
        el.style.cursor = ''
        setHover(null)
      }
    }

    function hasPick(): boolean {
      const l = live.current
      // A held string doesn't hold the camera, so only its close-up counts.
      const picked = !!l.selectedId && !stringOn()
      return !!rig.current.focus || picked || !!l.selectedGap || l.focusFloor !== null
    }

    /**
     * Closes whatever is picked, for a move that takes the reader off it. A
     * string stays lit and only its close-up ends (ticket 496).
     */
    function letGo() {
      const l = live.current
      const wasClose = !!rig.current.focus
      clearFocus(rig.current)
      if (stringOn()) {
        if (wasClose) l.onLeaveStop?.()
        if (l.focusFloor !== null) l.onLeaveFloor?.()
        return
      }
      if (l.selectedId) l.onSelect(null)
      if (l.selectedGap) l.onSelectGap?.(null)
      if (l.focusFloor !== null) l.onLeaveFloor?.()
    }

    /** Moves down (+) or up (-) the silo. False past either end. */
    function travel(dt: number): boolean {
      const r = rig.current
      const { shape, full } = live.current
      // Full-screen with a string lit, the ride ends at the last floor. Past it
      // is only the core, with no string in sight (ticket 498).
      const end = full && stringOn() ? scrollForFloor(shape.y.length - 1, shape) : 1
      if (!r.focus && ((r.t <= 0 && dt < 0) || (r.t >= end && dt > 0))) return false
      r.ease = ORBIT.easeS
      letGo()
      r.t = THREE.MathUtils.clamp(r.t + dt, 0, end)
      seatTrack(el, r.t)
      invalidate()
      return true
    }

    const nav = live.current.navRef
    if (nav) {
      nav.current = {
        travel,
        turn: (dAz) => {
          const r = rig.current
          r.ease = ORBIT.easeS
          r.spin = 0
          view.current.turned = true
          turn(r, dAz, 0)
          invalidate()
        },
        wholeTower: (on) => {
          const r = rig.current
          const out = on ?? r.zoom < 0.5
          if (out) letGo()
          r.zoom = out ? 1 : 0
          r.spin = 0
          r.ease = live.current.reducedMotion ? ORBIT.easeS : WHOLE_TOWER_S
          invalidate()
        },
        zoomStep: (dir) => {
          const r = rig.current
          const next = stepZoom(r.zoom, dir)
          if (next === r.zoom) return
          // Backing out leaves a close-up; stepping in from one keeps it.
          if (dir > 0 && r.focus && !stringOn()) letGo()
          r.zoom = next
          r.spin = 0
          r.ease = live.current.reducedMotion ? ORBIT.easeS : ZOOM_STEP_S
          invalidate()
        },
        recenter,
      }
    }

    /** The opening view at the level the reader is on: inside, nothing picked. */
    function recenter() {
      const r = rig.current
      letGo()
      r.az = RECENTER.az
      r.el = RECENTER.el
      r.pitch = RIDE.pitch
      r.zoom = RECENTER.zoom
      r.spin = 0
      r.ease = live.current.reducedMotion ? ORBIT.easeS : WHOLE_TOWER_S
      invalidate()
    }

    // A double-click on empty space recenters. On a dot it stays a pick.
    const onDoubleClick = (e: MouseEvent) => {
      if (pickAt(e.clientX, e.clientY)) return
      recenter()
      live.current.onRecenter?.()
    }

    // A trackpad pinch (or ctrl + wheel) zooms. A plain wheel stays the page
    // scroll, which travels between floors.
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return
      e.preventDefault()
      const r = rig.current
      r.zoom = THREE.MathUtils.clamp(r.zoom + e.deltaY * PINCH_ZOOM, ZOOM.min, 1)
      r.ease = ORBIT.easeS
      invalidate()
    }

    // The page scroll is the silo's position. A pick has already written its
    // own spot on the track, so only a real move away from it lets go.
    const onScroll = () => {
      const t = trackT(el)
      if (t === null) return
      const r = rig.current
      if (hasPick()) {
        if (Math.abs(t - r.t) <= PICK_HOLD) return
        letGo()
      }
      if (t === r.t) return
      // The zoom holds while scrolling, so the reader can ride the floors from
      // part way out.
      r.t = t
      r.ease = ORBIT.easeS
      invalidate()
    }

    // A reload partway down opens where the page is, with no glide. At the top,
    // the opening starts outside at the whole tower and glides in (ticket 247).
    const start = trackT(el)
    if (start !== null && !hasPick()) {
      const r = rig.current
      const l = live.current
      r.t = start
      const home = orbitForScroll(start, r.az, r.el, l.shape)
      if (l.intro && !l.reducedMotion && start < 0.01) {
        r.cur = zoomGoal(home, 1, l.phone, l.shape)
        r.ease = INTRO.glideS
      } else r.cur = home
      invalidate()
    }

    el.addEventListener('dblclick', onDoubleClick)
    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerup', onUp)
    el.addEventListener('pointercancel', onCancel)
    el.addEventListener('pointerleave', onLeave)
    el.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      if (nav) nav.current = null
      el.removeEventListener('dblclick', onDoubleClick)
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerup', onUp)
      el.removeEventListener('pointercancel', onCancel)
      el.removeEventListener('pointerleave', onLeave)
      el.removeEventListener('wheel', onWheel)
      window.removeEventListener('scroll', onScroll)
    }
  }, [gl, camera, invalidate])

  useFrame((_, delta) => {
    const l = live.current
    if (!l.active) return
    const r = rig.current
    const dt = Math.min(delta, 0.05)

    // A released drag carries on and fades out.
    if (r.spin && !r.dragging) {
      turn(r, r.spin * dt, 0)
      r.spin *= Math.exp(-4 * dt)
      if (Math.abs(r.spin) < 0.01) r.spin = 0
    }

    // The phone preview in the page turns slowly on its own (ticket 248).
    // It waits for the opening glide to land.
    if (l.preview && l.motion && !l.intro && !r.focus && !r.dragging) {
      r.az += PREVIEW_SPIN * dt
    }

    const { shape } = l
    // A released phone swipe glides on (ticket 270).
    if (r.glide && !r.dragging) {
      if (r.focus || !l.full) r.glide = 0
      else [r.t, r.glide] = rideCoast(r.t, r.glide, dt)
    }

    // Ticket 497: riding turns with the string, until a finger turns it by hand.
    const v = view.current
    if (r.focus || !l.string) v.turned = false
    else if (l.full && !v.turned) {
      const y = rideHeight(r.t, shape)
      // Let go, it faces the stop nearest to where the swipe will come to rest.
      // Halfway between two shows neither.
      const rest = rideHeight(r.t + r.glide / RIDE.coastDecay, shape)
      const stop = r.dragging ? null : stopNear(l.string.path, rest)
      const az = stop ? headingTo(stop) : headingAt(l.string.path, y)
      if (az !== null) r.az += wrapAngle(az - r.az) * (1 - Math.exp(-6 * dt))
    }
    if (r.via && (!r.focus || r.dragging || (r.via.left -= dt) <= 0)) r.via = null

    // Phone full-screen rides at eye height and looks freely (ticket 270).
    const base =
      r.focus?.orbit ??
      (l.full ? rideOrbit(r.t, r.az, r.pitch, shape) : orbitForScroll(r.t, r.az, r.el, shape))
    const goal = r.zoom ? zoomGoal(base, r.zoom, l.phone, shape) : (r.via?.orbit ?? base)
    // The floor being ridden, not where a tipped view happens to look.
    const at = r.focus ? base.y : rideHeight(r.t, shape)
    const floor = floorForHeight(at, shape)
    if (floor !== floorNow.current) {
      floorNow.current = floor
      l.onFloorChange?.(floor)
    }
    let settled = !r.spin && !r.glide && !r.via
    for (const k of ORBIT_KEYS) {
      const gap = k === 'az' ? wrapAngle(goal.az - r.cur.az) : goal[k] - r.cur[k]
      if (l.reducedMotion || (Math.abs(gap) < 0.001 && Math.abs(r.vel[k]) < 0.001)) {
        r.cur[k] = goal[k]
        r.vel[k] = 0
        continue
      }
      const [value, velocity] = smoothDamp(r.cur[k], r.cur[k] + gap, r.vel[k], r.ease, dt)
      r.cur[k] = value
      r.vel[k] = velocity
      settled = false
    }

    const { pos, look } = orbitPose(r.cur)
    camera.position.set(pos.x, pos.y, pos.z)
    camera.lookAt(look.x, look.y, look.z)
    if (l.tighten && shiftView(l, v, camera as THREE.PerspectiveCamera, gl.domElement, dt)) {
      settled = false
    }

    // Ticket 498: say when the string's stop here is out of sight. A moment's
    // wait keeps a swipe that only passes by from changing the button.
    if (l.tighten && !r.dragging) {
      const stop =
        l.full && l.string && !l.string.whole
          ? stopNear(l.string.path, rideHeight(r.t, shape))
          : null
      let away = false
      if (stop && v.c) {
        camera.updateMatrixWorld()
        projected.set(stop.x, stop.y, stop.z).project(camera)
        const x = ((projected.x + 1) / 2) * v.c.W
        const y = ((1 - projected.y) / 2) * v.c.H
        away = projected.z > 1 || projected.z < -1 || outOfClear({ x, y }, v.c)
      }
      awayFor.current = away === awayNow.current ? 0 : awayFor.current + dt
      if (away !== awayNow.current && (settled || awayFor.current > AWAY_WAIT)) {
        awayNow.current = away
        l.onStringAway?.(away)
      }
    }

    // Fog thins and the floors even out as the camera backs out of the tower.
    const out = zoomAmount(r.cur.R, shape)
    const { glass } = l
    setUniform(glass.out, out)
    setUniform(glass.fog, fogForZoom(out, shape))
    setFog(scene, glass.fog.value)
    // The lit floor follows the floor being ridden, not the zoomed camera.
    setUniform(
      glass.floor,
      THREE.MathUtils.clamp((shape.y[0]! - at) / floorGap(shape), 0, shape.y.length - 1)
    )
    // Ticket 495: the surroundings dim around a string and come back after it.
    const quietGap = (l.spot ? QUIET.string : QUIET.rest) - glass.quiet.value
    if (l.tighten && quietGap !== 0) {
      const near = l.reducedMotion || Math.abs(quietGap) < 0.002
      setUniform(
        glass.quiet,
        glass.quiet.value + quietGap * (near ? 1 : 1 - Math.exp(-7 * dt))
      )
      settled = false
    }
    const isOut = r.zoom >= 0.5
    if (isOut !== outNow.current) {
      outNow.current = isOut
      l.onWholeTowerChange?.(isOut)
    }
    if (r.zoom !== zoomNow.current) {
      zoomNow.current = r.zoom
      l.onZoomChange?.(r.zoom)
    }

    // With the loop on demand, keep drawing until the move settles.
    if (!settled && !l.motion) invalidate()
  })

  return null
}

// ─── The cage, sky and hub ───────────────────────────────────────────────────

function disposeAll(objects: readonly (THREE.Points | THREE.Line | THREE.Mesh)[]) {
  for (const o of objects) {
    o.geometry.dispose()
    ;(o.material as THREE.Material).dispose()
  }
}

const FOG_GLSL = /* glsl */ `
float fogF(float d) { float x = uDensity * d; return exp(-x * x); }
`

const GLASS_VERT = /* glsl */ `
varying vec2 vUv;
varying float vD;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vD = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`

/** A glass floor: a faint fill, a lit rim, and a little grain. The camera's floor is brightest. */
const PLATE_FRAG = /* glsl */ `
uniform vec3 uTint;
uniform float uIdx;
uniform float uFloor;
uniform float uOut;
uniform float uDensity;
uniform float uEdge;
uniform float uFill;
uniform float uQuiet;
varying vec2 vUv;
varying float vD;
${FOG_GLSL}
void main() {
  float r = length(vUv - 0.5) * 2.0;
  if (r > 1.0) discard;
  float lit = max(0.0, 1.0 - abs(uFloor - uIdx));
  float dim = mix(mix(0.35, 1.0, lit), 0.85, uOut);
  float edge = smoothstep(0.95, 0.995, r) * (1.0 - smoothstep(0.995, 1.0, r));
  float fill = uFill * (1.0 - r * 0.7);
  float a = (fill + edge * uEdge) * dim * uQuiet * fogF(vD);
  gl_FragColor = vec4(uTint * a, 1.0);
  #include <colorspace_fragment>
}
`

/**
 * Normals and view rays are normalized here, not in the vertex shader: after
 * interpolation a "unit" vector can be a hair long, a dot product a hair over
 * 1, and `pow` of the negative base that follows is NaN on Apple GPUs. One NaN
 * pixel on the core became a black hole once the glow spread it (ticket 267),
 * so every `pow` base is clamped too.
 */
const SAFE_GLSL = /* glsl */ `
vec3 safeNormalize(vec3 v) {
  return v / max(length(v), 1e-6);
}
`

/** The glass wall: almost clear, a band of light at each floor, brighter at the edges. */
const SHELL_VERT = /* glsl */ `
varying float vY;
varying float vD;
varying vec3 vN;
varying vec3 vV;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vY = wp.y;
  vec4 mv = viewMatrix * wp;
  vD = -mv.z;
  // Left unnormalized: the fragment shader normalizes them safely.
  vN = normalMatrix * normal;
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`

const SHELL_FRAG = /* glsl */ `
uniform vec3 uTint;
uniform float uLevels[${SILO_FLOORS.length}];
uniform float uDensity;
uniform float uQuiet;
varying float vY;
varying float vD;
varying vec3 vN;
varying vec3 vV;
${FOG_GLSL}
${SAFE_GLSL}
void main() {
  float bands = 0.0;
  for (int i = 0; i < ${SILO_FLOORS.length}; i++) {
    float d = (vY - uLevels[i]) / 2.6;
    bands += exp(-d * d);
  }
  float rim = pow(clamp(1.0 - abs(dot(safeNormalize(vN), safeNormalize(vV))), 0.0, 1.0), 3.0);
  float a = (bands * 0.022 + rim * 0.005) * uQuiet * fogF(vD);
  gl_FragColor = vec4(uTint * a, 1.0);
  #include <colorspace_fragment>
}
`

/** The light that rises from the core up through every floor. */
const COLUMN_FRAG = /* glsl */ `
uniform float uDensity;
uniform float uQuiet;
varying vec2 vUv;
varying float vD;
${FOG_GLSL}
void main() {
  float a = 0.03 * uQuiet * (0.2 + 0.8 * (1.0 - vUv.y)) * fogF(vD);
  gl_FragColor = vec4(vec3(1.0, 0.8, 0.45) * a, 1.0);
  #include <colorspace_fragment>
}
`

const CORE_VERT = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalMatrix * normal;
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`

/**
 * Soft gold, a little lighter at the middle, breathing slowly while motion is
 * on. Kept dim on purpose (founder 2026-11-21: "subtle but noticeable").
 */
const SPHERE_FRAG = /* glsl */ `
uniform float uTime;
uniform float uQuiet;
varying vec3 vN;
varying vec3 vV;
${SAFE_GLSL}
void main() {
  float fr = pow(clamp(1.0 - dot(safeNormalize(vN), safeNormalize(vV)), 0.0, 1.0), 2.2);
  float breathe = 0.94 + 0.06 * sin(uTime * 0.9);
  vec3 c = mix(vec3(0.26, 0.2, 0.11), vec3(0.17, 0.11, 0.04), fr) * (0.8 + fr * 0.5) * breathe * uQuiet;
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}
`

const glassBlend = {
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
} as const

/** One glass plate per floor and the glass wall (ticket 246). Nothing in here is a label. */
function GlassTower({ glass, shape }: { glass: Glass; shape: SiloShape }) {
  const tints = useContext(Tighten) ? COOL_PLATE_TINTS : PLATE_TINTS
  const objects = useMemo(() => {
    const out: THREE.Mesh[] = []
    shape.y.forEach((y, k) => {
      const tint = new THREE.Color(tints[k] ?? tints[0])
      const m = new THREE.Mesh(
        new THREE.CircleGeometry(shape.R, 160),
        new THREE.ShaderMaterial({
          ...glassBlend,
          side: THREE.DoubleSide,
          vertexShader: GLASS_VERT,
          fragmentShader: PLATE_FRAG,
          uniforms: {
            uTint: { value: tint },
            uIdx: { value: k },
            uFloor: glass.floor,
            uOut: glass.out,
            uDensity: glass.fog,
            uEdge: { value: 0.2 },
            uFill: { value: 0.0015 },
            uQuiet: glass.quiet,
          },
        })
      )
      m.rotation.x = -Math.PI / 2
      m.position.y = y
      m.renderOrder = -1
      out.push(m)
    })
    const top = shellTop(shape)
    const bottom = shellBottom(shape)
    const shell = new THREE.Mesh(
      new THREE.CylinderGeometry(shape.R + 0.6, shape.R + 0.6, top - bottom, 160, 1, true),
      new THREE.ShaderMaterial({
        ...glassBlend,
        side: THREE.DoubleSide,
        vertexShader: SHELL_VERT,
        fragmentShader: SHELL_FRAG,
        uniforms: {
          uTint: { value: new THREE.Color(GOLD) },
          uLevels: { value: [...shape.y] },
          uQuiet: glass.quiet,
          uDensity: glass.fog,
        },
      })
    )
    shell.position.y = (top + bottom) / 2
    shell.renderOrder = -1
    return [...out, shell]
  }, [glass, shape, tints])
  useEffect(() => () => disposeAll(objects), [objects])
  return (
    <>
      {objects.map((o, i) => (
        <primitive key={i} object={o} />
      ))}
    </>
  )
}

/**
 * Far stars and the dust inside the silo, fixed and seeded, with the gold node
 * network drifting among the stars (ticket 319).
 */
function Sky({
  phone,
  dot,
  shape,
  glass,
  motion,
}: {
  phone: boolean
  dot: THREE.Texture
  shape: SiloShape
  glass: Glass
  motion: boolean
}) {
  const objects = useMemo(() => {
    const rand = seededRandom(7)
    const n = phone ? 1100 : 2000
    const pos = new Float32Array(n * 3)
    const col = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      const u = rand() * 2 - 1
      const a = rand() * Math.PI * 2
      const r = 380 + rand() * 200
      const s = Math.sqrt(1 - u * u)
      pos.set([r * s * Math.cos(a), r * u, r * s * Math.sin(a)], i * 3)
      // Kept under the bloom threshold so stars stay pin-sharp, never fuzzy.
      const w = 0.3 + rand() * 0.4
      col.set(rand() < 0.5 ? [w, w * 0.82, w * 0.5] : [w, w * 0.95, w * 0.9], i * 3)
    }
    const starGeo = new THREE.BufferGeometry()
    starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    starGeo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    // A hard 1-2px square twinkles as the view turns, landing on one pixel
    // or two. A soft 2.6px disc covers the same pixels from frame to frame.
    const stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({
        size: 2.6,
        sizeAttenuation: false,
        map: dot,
        vertexColors: true,
        transparent: true,
        opacity: 0.6,
        fog: false,
        depthWrite: false,
      })
    )

    // A little dust, kept sparse: hundreds of motes read as haze.
    const m = phone ? 60 : 120
    const mp = new Float32Array(m * 3)
    const top = shellTop(shape)
    const bottom = shellBottom(shape)
    for (let i = 0; i < m; i++) {
      const r = Math.sqrt(rand()) * (shape.R - 1)
      const a = rand() * Math.PI * 2
      mp.set([Math.cos(a) * r, top - rand() * (top - bottom), Math.sin(a) * r], i * 3)
    }
    const moteGeo = new THREE.BufferGeometry()
    moteGeo.setAttribute('position', new THREE.BufferAttribute(mp, 3))
    const motes = new THREE.Points(
      moteGeo,
      // Big enough to stay over a couple of pixels from across the tower.
      new THREE.PointsMaterial({
        size: 0.7,
        map: dot,
        color: 0xf6d58a,
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    )
    return [stars, motes]
  }, [phone, dot, shape])
  useEffect(() => () => disposeAll(objects), [objects])
  return (
    <>
      {objects.map((o, i) => (
        <primitive key={i} object={o} />
      ))}
      <SkyNetwork glass={glass} motion={motion} />
    </>
  )
}

/** Fixed, so the sky is the same on every visit. */
const NETWORK_SEED = 319

/**
 * Ticket 319: the gold node network from /coming-soon, on the star shell so it
 * turns with the sky (sky-network.ts). On the glass clock, so reduced motion
 * is one still frame.
 */
function SkyNetwork({ glass, motion }: { glass: Glass; motion: boolean }) {
  const net = useMemo(() => new SkyNetworkView(NETWORK_SEED), [])
  const size = useThree((s) => s.size)
  const dpr = useThree((s) => s.viewport.dpr)
  useEffect(() => net.setResolution(size.width, size.height, dpr), [net, size, dpr])
  useEffect(() => () => net.dispose(), [net])
  useFrame(({ camera }) => net.update(glass.time.value, motion, camera))
  return <primitive object={net.object} />
}

/** Where the money settles: a smooth glowing core with a halo, and a column of light up the tower. */
function Core({
  glow,
  motion,
  glass,
  shape,
}: {
  glow: THREE.Texture
  motion: boolean
  glass: Glass
  shape: SiloShape
}) {
  const { hub, hubR } = shape
  const objects = useMemo(() => {
    const sphere = new THREE.Mesh(
      new THREE.SphereGeometry(shape.hubR, 64, 48),
      new THREE.ShaderMaterial({
        vertexShader: CORE_VERT,
        fragmentShader: SPHERE_FRAG,
        uniforms: { uTime: glass.time, uQuiet: glass.quiet },
      })
    )
    sphere.position.set(shape.hub.x, shape.hub.y, shape.hub.z)
    const height = shellTop(shape) - shape.hub.y
    const column = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.35, height, 16, 1, true),
      new THREE.ShaderMaterial({
        ...glassBlend,
        vertexShader: GLASS_VERT,
        fragmentShader: COLUMN_FRAG,
        uniforms: { uDensity: glass.fog, uQuiet: glass.quiet },
      })
    )
    column.position.set(shape.hub.x, shape.hub.y + height / 2, shape.hub.z)
    return [sphere, column]
  }, [glass, shape])
  useEffect(() => () => disposeAll(objects), [objects])
  const glowRef = useRef<THREE.SpriteMaterial>(null)
  useFrame((_, delta) => {
    if (motion) setUniform(glass.time, glass.time.value + Math.min(delta, 0.05))
    if (glowRef.current) glowRef.current.opacity = 0.28 * glass.quiet.value
  })
  return (
    <>
      {objects.map((o, i) => (
        <primitive key={i} object={o} />
      ))}
      <sprite position={[hub.x, hub.y, hub.z]} scale={hubR * 5}>
        <spriteMaterial
          ref={glowRef}
          map={glow}
          color={GOLD_BRIGHT}
          transparent
          opacity={0.28}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </sprite>
    </>
  )
}

/** Replaces NaN or Inf with the background, so a bad pixel stays one pixel. */
const NAN_GUARD = {
  name: 'NanGuard',
  uniforms: { tDiffuse: { value: null }, uBg: { value: BG_FOR_COMPOSER } },
  vertexShader: /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse;
uniform vec3 uBg;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(tDiffuse, vUv);
  bool bad = any(isnan(c)) || any(isinf(c));
  gl_FragColor = bad ? vec4(uBg, 1.0) : c;
}
`,
}

/**
 * The real glow (desktop only; phones keep the baked sprites). three's own
 * composer, so there's no new package. Takes over drawing the frame.
 */
function Bloom() {
  const { gl, scene, camera, size } = useThree()
  const dpr = useThree((s) => s.viewport.dpr)
  const fx = useMemo(() => {
    // The composer draws into its own target, which skips the canvas's
    // antialiasing, so the target gets its own (4x MSAA). Without it the thin
    // links come out jagged on desktop.
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })
    const composer = new EffectComposer(gl, target)
    composer.addPass(new RenderPass(scene, camera))
    // The glow's blur spreads a bad pixel across its coarse levels: one NaN
    // turned into a black block hundreds of pixels wide (ticket 267). This
    // pass swaps any NaN or Inf for the background before the glow sees it.
    composer.addPass(new ShaderPass(NAN_GUARD))
    // A high threshold and a short reach: only the bright bits glow, so the
    // dark between them stays clear (founder 2026-11-21: no haze).
    const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.25, 0.4)
    composer.addPass(bloom)
    composer.addPass(new OutputPass())
    return { composer, bloom }
  }, [gl, scene, camera])
  useEffect(() => {
    fx.composer.setPixelRatio(dpr)
    // The glow runs at the composer's full size. Smaller, thin lines and small
    // dots fall between its pixels as the view moves, and the glow flickers.
    fx.composer.setSize(size.width, size.height)
  }, [fx, size, dpr])
  useEffect(() => {
    gl.setClearColor(BG_FOR_COMPOSER, 1)
    return () => {
      gl.setClearColor(BG, 1)
      fx.bloom.dispose()
      fx.composer.dispose()
    }
  }, [fx, gl])
  useFrame((_, delta) => fx.composer.render(delta), 1)
  return null
}

// ─── Floor rings ─────────────────────────────────────────────────────────────

/** How far a ring reaches from its center along the wall, for picking. */
function haloReach(h: Halo): number {
  return h.floor === 0 ? h.radius + 1.5 : h.radius * CLUSTER_WIDE + 1.5
}

function Halos({
  halos,
  colorBy,
  focusFloor,
  textures,
  shape,
  glass,
}: {
  shape: SiloShape
  halos: readonly Halo[]
  colorBy: ColorBy
  focusFloor: number | null
  textures: Textures
  glass: Glass
}) {
  return (
    <>
      {halos.map((h) => {
        const color = haloColor(h, colorBy)
        const lit = focusFloor === h.floor
        return (
          <HaloRing
            key={`${h.familyIndex}:${h.floor}`}
            h={h}
            shape={shape}
            color={color}
            lit={lit}
            textures={textures}
            glass={glass}
          />
        )
      })}
    </>
  )
}

/** Seconds for a ring to brighten or dim when its floor is picked. */
const HALO_EASE_S = 0.35

function HaloRing({
  h,
  shape,
  color,
  lit,
  textures,
  glass,
}: {
  h: Halo
  shape: SiloShape
  color: string
  lit: boolean
  textures: Textures
  glass: Glass
}) {
  const invalidate = useThree((s) => s.invalidate)
  const ringRef = useRef<THREE.MeshBasicMaterial>(null)
  const crowdRef = useRef<THREE.SpriteMaterial>(null)
  // Eased, never snapped: a whole floor of rings jumping at once reads as a flash.
  useFrame((_, delta) => {
    const m = ringRef.current
    if (!m) return
    const quiet = glass.quiet.value
    if (crowdRef.current) crowdRef.current.opacity = 0.14 * Math.max(0.45, quiet)
    const goal = (lit ? 0.26 : 0.1) * quiet
    const gap = goal - m.opacity
    if (Math.abs(gap) < 0.002) {
      if (gap !== 0) m.opacity = goal
      return
    }
    m.opacity += gap * (1 - Math.exp(-Math.min(delta, 0.05) / (HALO_EASE_S / 4)))
    invalidate()
  })
  return (
    <group position={[h.center.x, h.center.y, h.center.z]}>
      {/* A flat ring on the plate, long along the wall like its cluster. */}
      <group rotation={[0, haloTurn(h, shape), 0]}>
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[
            (h.floor === 0 ? h.radius + 1.5 : h.radius * CLUSTER_WIDE + 1.5) * 2.2,
            (h.radius + 1.5) * 2.2,
            1,
          ]}
          renderOrder={1}
        >
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial
            ref={ringRef}
            map={textures.ring}
            color={color}
            transparent
            opacity={0.1}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>
      {h.floor === 0 && (
        // The shopper crowd: one soft glow, never a dot per person.
        <sprite scale={shape.crowdR * 2} renderOrder={1}>
          <spriteMaterial
            ref={crowdRef}
            map={textures.glow}
            color={color}
            transparent
            opacity={0.14}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </sprite>
      )}
    </group>
  )
}

/** Turns a flat ring so its long side runs along the wall at its wedge. */
function haloTurn(h: Halo, shape: SiloShape): number {
  const a = wedgeAngle(h.familyIndex, h.floor, shape)
  return Math.atan2(-Math.cos(a), -Math.sin(a))
}

// ─── Links and pulses ────────────────────────────────────────────────────────

function linkCurve(s: Shown) {
  const [a, b, c, d] = linkControlPoints(s.from, s.p)
  return new THREE.CubicBezierCurve3(v3(a), v3(b), v3(c), v3(d))
}

/** What every strand component needs (ticket 319). */
interface StrandProps {
  /** The glass clock: strands move only while the motion is on. */
  time: { value: number }
}

/**
 * One set of strands for a component, sized to the canvas. Callers refill it
 * when their data changes.
 */
function useStrandSet(role: StrandRole, time: { value: number }) {
  const cool = useContext(Tighten)
  const set = useMemo(
    () => new StrandSet({ role, segments: LINK_SEGMENTS, time, cool }),
    [role, time, cool]
  )
  const size = useThree((s) => s.size)
  useEffect(() => set.setResolution(size.width, size.height), [set, size])
  useEffect(() => () => set.dispose(), [set])
  return set
}

/** Fills a set whenever its strands change, and redraws once with the loop on demand. */
function useStrands(set: StrandSet, specs: readonly StrandSpec[], picked = false) {
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    set.setStrands(specs)
    set.setPicked(picked)
    invalidate()
  }, [set, specs, picked, invalidate])
}

/** One line per linked business, from its family's crowd down to it. */
function Links({
  shown,
  colorBy,
  selectedId,
  spot,
  crowd,
  whole,
  time,
}: {
  shown: readonly Shown[]
  colorBy: ColorBy
  selectedId: string | null
  spot: Spotlight | null
  /** Ticket 495: whose line is on the string. Null keeps the ticket 329 levels. */
  crowd: ReadonlySet<string> | null
  /** Whole String: the lines off it step back further. */
  whole: boolean
} & StrandProps) {
  const set = useStrandSet('link', time)
  const rest = useContext(Tighten) ? REST_LINK.cool : REST_LINK.today
  const specs = useMemo(
    () =>
      shown
        .filter((s) => s.on && s.b.linked)
        .map((s): StrandSpec => {
          // The reader's own line, as its shopper or its owner (ticket 320), stays bright.
          // With a pick (ticket 329), only its chain keeps a line worth reading.
          const k = crowd
            ? crowd.has(s.b.id)
              ? STRING_LINE.on
              : STRING_LINE.link * (whole ? 0.5 : 1)
            : s.b.id === selectedId
              ? 0.95
              : spot
                ? spot.ids.has(s.b.id)
                  ? 0.6
                  : SPOTLIGHT_DIM
                : s.b.isYou || s.b.isOwned
                  ? 0.85
                  : rest
          return {
            curve: linkCurve(s),
            from: new THREE.Color(crowdColor(s.b.familyIndex, colorBy)).multiplyScalar(k),
            to: new THREE.Color(colorForBusiness(s.b, colorBy)).multiplyScalar(k),
            seed: strandSeed(s.b.id),
          }
        }),
    [shown, colorBy, selectedId, spot, crowd, whole, rest]
  )
  useStrands(set, specs, !!crowd)
  return <primitive object={set.object} />
}

/**
 * The reader's own receipts still in review (ticket 250): a dashed gold line
 * from their family's crowd to the business, so they see their connection the
 * moment they send a receipt. An owner sees the same dashed line into their
 * own business while a shopper's receipt waits for their Approve (ticket 320).
 * Only the reader's own page carries `youPending` and `ownedPending`, so no
 * one else ever sees these.
 */
function PendingLinks({
  shown,
  spot,
  time,
}: { shown: readonly Shown[]; spot: Spotlight | null } & StrandProps) {
  const set = useStrandSet('pending', time)
  const specs = useMemo(() => {
    const gold = new THREE.Color(GOLD_BRIGHT)
    const faint = gold.clone().multiplyScalar(0.15)
    return shown
      .filter((s) => s.on && (s.b.youPending || s.b.ownedPending) && !s.b.linked)
      .map((s): StrandSpec => {
        const c = !spot || spot.ids.has(s.b.id) ? gold : faint
        return { curve: linkCurve(s), from: c, to: c, seed: 0 }
      })
  }, [shown, spot])
  useStrands(set, specs)
  return <primitive object={set.object} />
}

/** One gold pulse per link every one to two minutes (silo-layout pulseSchedule). */
function Pulses({
  shown,
  spot,
  dot,
}: {
  shown: readonly Shown[]
  spot: Spotlight | null
  dot: THREE.Texture
}) {
  const links = useMemo(() => shown.filter((s) => s.on && s.b.linked), [shown])
  const curves = useMemo(() => links.map(linkCurve), [links])
  const slots = useMemo(() => pulseSchedule(links.map((s) => s.b.id)), [links])
  const points = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(links.length * 3), 3))
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(links.length * 3), 3))
    const obj = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        size: 2.6,
        map: dot,
        vertexColors: true,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    )
    obj.frustumCulled = false
    return obj
  }, [links, dot])
  useEffect(() => () => disposeAll([points]), [points])

  const gold = useMemo(() => new THREE.Color(GOLD_BRIGHT), [])
  const at = useMemo(() => new THREE.Vector3(), [])
  useFrame(() => {
    const pos = points.geometry.getAttribute('position') as THREE.BufferAttribute
    const col = points.geometry.getAttribute('color') as THREE.BufferAttribute
    const now = Date.now()
    slots.forEach((slot, i) => {
      const t = pulseProgress(slot, now)
      // A resting pulse is black, which adds nothing to the picture. With a
      // pick, only lines on its chain pulse.
      const off = t === null || (spot !== null && !spot.ids.has(links[i]!.b.id))
      const k = off ? 0 : Math.sin(Math.PI * t)
      curves[i]!.getPoint(t ?? 0, at)
      pos.setXYZ(i, at.x, at.y, at.z)
      col.setXYZ(i, gold.r * k, gold.g * k, gold.b * k)
    })
    pos.needsUpdate = true
    col.needsUpdate = true
  })

  if (links.length === 0) return null
  return <primitive object={points} />
}

/** The bright dot that leads a line drawing in. */
function useHead(dot: THREE.Texture) {
  const head = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3))
    const obj = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        size: 4.2,
        map: dot,
        color: GOLD_BRIGHT,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    )
    obj.frustumCulled = false
    obj.visible = false
    return obj
  }, [dot])
  useEffect(() => () => disposeAll([head]), [head])
  return head
}

/**
 * Demo mode (ticket 249): the sample's newest receipt. Its line grows along the
 * same curve as the resting link, a bright head leading, then fades back into
 * the map before the next one. One strand, refilled only when the next receipt
 * lands. The pick follows demoArrivalAt over every linked business, the same
 * list the ticker reads, so the line and the ticker always name the same
 * business. An arriving line is a little wider than a resting one, so it reads
 * as new.
 */
function Arrivals({
  shown,
  dot,
  time,
}: { shown: readonly Shown[]; dot: THREE.Texture } & StrandProps) {
  const links = useMemo(() => shown.filter((s) => s.b.linked), [shown])
  const set = useStrandSet('draw', time)
  const head = useHead(dot)
  const gold = useMemo(() => new THREE.Color(GOLD_BRIGHT), [])

  const flying = useRef<{ seq: number; curve: THREE.CubicBezierCurve3 | null }>({
    seq: -1,
    curve: null,
  })
  // A new set (the tower's shape changed) starts empty, so the next frame refills it.
  useEffect(() => {
    flying.current.seq = -1
  }, [set])
  const at = useMemo(() => new THREE.Vector3(), [])
  // Written each frame through refs, the way three objects are meant to be.
  const headRef = useRef<THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>>(null)
  useFrame(() => {
    const hd = headRef.current
    if (!hd) return
    const a = demoArrivalAt(Date.now(), links.length)
    const s = a ? links[a.index] : undefined
    if (!a || !s || !s.on) {
      set.setVisible(false)
      hd.visible = false
      return
    }
    const f = flying.current
    if (a.seq !== f.seq || !f.curve) {
      f.seq = a.seq
      f.curve = linkCurve(s)
      set.setStrands([{ curve: f.curve, from: gold, to: gold, seed: strandSeed(s.b.id) }])
    }
    set.setVisible(true)
    set.setReveal(a.grow)
    set.setOpacity(0.9 * a.glow)
    f.curve.getPoint(a.grow, at)
    const hp = hd.geometry.getAttribute('position') as THREE.BufferAttribute
    hp.setXYZ(0, at.x, at.y, at.z)
    hp.needsUpdate = true
    hd.material.opacity = a.grow < 1 ? 1 : a.glow
    hd.visible = true
  })

  return (
    <>
      <primitive object={set.object} />
      <primitive ref={headRef} object={head} />
    </>
  )
}

/**
 * Ticket 298, See Your Line: the reader's own line draws in once, the same way
 * a Demo arrival does (a bright head leading), then fades into the resting
 * line underneath: dashed while in review, solid gold once counted. The clock
 * only runs while the motion is on and the map is on screen, so a paused or
 * hidden map picks up where it left off. Reduced motion never plays it; the
 * resting line is already there.
 */
function YourLineDraw({
  shown,
  id,
  dot,
  running,
  time,
}: {
  shown: readonly Shown[]
  id: string
  dot: THREE.Texture
  running: boolean
} & StrandProps) {
  const target = shown.find((s) => s.b.id === id && s.on) ?? null
  const curve = useMemo(() => (target ? linkCurve(target) : null), [target])
  const set = useStrandSet('draw', time)
  const head = useHead(dot)

  // The curve goes into the set once; each frame only shows more of it.
  const specs = useMemo((): readonly StrandSpec[] => {
    if (!curve) return []
    const gold = new THREE.Color(GOLD_BRIGHT)
    return [{ curve, from: gold, to: gold, seed: strandSeed(id) }]
  }, [curve, id])
  useStrands(set, specs)

  // Milliseconds of draw-in played so far, and whether it's over.
  const played = useRef({ ms: 0, done: false })
  const at = useMemo(() => new THREE.Vector3(), [])
  // Written each frame through refs, the way three objects are meant to be.
  const headRef = useRef<THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>>(null)
  useFrame((_, delta) => {
    const hd = headRef.current
    if (!hd) return
    const p = played.current
    const f = curve && !p.done && running ? step(p, delta) : null
    if (!f || !curve) {
      set.setVisible(false)
      hd.visible = false
      return
    }
    set.setVisible(true)
    set.setReveal(f.grow)
    set.setOpacity(0.95 * f.glow)
    curve.getPoint(f.grow, at)
    const hp = hd.geometry.getAttribute('position') as THREE.BufferAttribute
    hp.setXYZ(0, at.x, at.y, at.z)
    hp.needsUpdate = true
    hd.material.opacity = f.glow
    hd.visible = true
  })

  return (
    <>
      <primitive object={set.object} />
      <primitive ref={headRef} object={head} />
    </>
  )
}

/** Moves the draw-in clock on one frame. A long gap (a background tab) never skips it. */
function step(p: { ms: number; done: boolean }, delta: number) {
  p.ms += Math.min(delta, 0.1) * 1000
  const f = yourLineDrawAt(p.ms)
  if (!f && p.ms > YOUR_LINE_DRAW.delayMs) p.done = true
  return f
}

/** From the buyer to the seller, bowing in toward the core like the shopper links. */
function supplyCurve(a: Point3, b: Point3) {
  const [p0, p1, p2, p3] = linkControlPoints(a, b)
  return new THREE.CubicBezierCurve3(v3(p0), v3(p1), v3(p2), v3(p3))
}

/**
 * Demo mode: businesses buying from businesses, one faint line each, down the
 * floors. A business-to-business line is thinner than a shopper's, so the
 * floors stay calm. In the kind colours a line runs from the buyer's colour to
 * the seller's, so a cafe buying from a woodshop reads as green into orange. A
 * picked business lights its own lines; a running trail dims them all.
 * Refilled only when the data, colours or pick change, never per frame.
 */
function SupplyLinks({
  shown,
  supply,
  colorBy,
  selectedId,
  spot,
  dimmed,
  whole,
  time,
}: {
  shown: readonly Shown[]
  supply: readonly DemoSupplyLink[]
  colorBy: ColorBy
  selectedId: string | null
  spot: Spotlight | null
  dimmed: boolean
  whole: boolean
} & StrandProps) {
  const set = useStrandSet('supply', time)
  const tight = useContext(Tighten)
  const rest = tight ? REST_SUPPLY.cool : REST_SUPPLY.today
  const on = tight ? STRING_LINE.on : 0.8
  const off = tight ? STRING_LINE.supply * (whole ? 0.5 : 1) : SPOTLIGHT_DIM * 0.4
  const specs = useMemo(() => {
    const byId = new Map(shown.map((s) => [s.b.id, s]))
    const out: StrandSpec[] = []
    for (const l of supply) {
      const a = byId.get(l.from)
      const b = byId.get(l.to)
      if (!a || !b || !a.on || !b.on) continue
      // Ticket 329: a pick lights its whole chain, up and down the floors.
      const lit = spot
        ? isChainLink(l, spot)
        : selectedId !== null && (l.from === selectedId || l.to === selectedId)
      const k = lit ? on : spot ? off : dimmed ? 0.05 : rest
      out.push({
        curve: supplyCurve(a.p, b.p),
        from: new THREE.Color(colorBy === 'category' ? familyColor(a.b.familyIndex) : GOLD).multiplyScalar(k),
        to: new THREE.Color(colorBy === 'category' ? familyColor(b.b.familyIndex) : GOLD).multiplyScalar(k),
        seed: strandSeed(`${l.from}>${l.to}`),
      })
    }
    return out
  }, [shown, supply, colorBy, selectedId, spot, dimmed, rest, on, off])
  useStrands(set, specs, tight && !!spot)
  return <primitive object={set.object} />
}

/** One run of the spark along the newest hop, then a short rest. */
const TRAIL_SPARK_MS = 1600
const TRAIL_REST_MS = 500

/**
 * Follow a Dollar: the path from the shoppers to the shop, then down the
 * supply lines. Hops already taken are bright gold, the rest of the way faint,
 * and a spark runs the newest hop while motion is on. The trail line is the
 * widest on the map: it is what the reader is following. Filled once per stop.
 */
function TrailPath({
  shown,
  trail,
  dot,
  motion,
  time,
}: {
  shown: readonly Shown[]
  trail: { ids: readonly string[]; stop: number }
  dot: THREE.Texture
  motion: boolean
} & StrandProps) {
  const set = useStrandSet('trail', time)
  const tight = useContext(Tighten)
  const { specs, hop } = useMemo(() => {
    const byId = new Map(shown.map((s) => [s.b.id, s]))
    const stops = trail.ids.map((id) => byId.get(id)).filter((s): s is Shown => !!s)
    const curves: THREE.Curve<THREE.Vector3>[] = []
    if (stops[0]) curves.push(linkCurve(stops[0]))
    for (let i = 1; i < stops.length; i++) curves.push(supplyCurve(stops[i - 1]!.p, stops[i]!.p))
    const bright = tight
      ? new THREE.Color(GOLD).multiplyScalar(TRAIL_LIFT)
      : new THREE.Color(GOLD_BRIGHT)
    const faint = new THREE.Color(GOLD).multiplyScalar(0.22)
    return {
      specs: curves.map((curve, i): StrandSpec => {
        const tint = i <= trail.stop ? bright : faint
        return { curve, from: tint, to: tint, seed: strandSeed(stops[i]?.b.id ?? String(i)) }
      }),
      hop: curves[Math.min(trail.stop, curves.length - 1)] ?? null,
    }
  }, [shown, trail, tight])
  useStrands(set, specs)
  const spark = useHead(dot)

  // Each new stop starts its spark from the top of the hop.
  const started = useRef(0)
  useEffect(() => {
    started.current = performance.now()
  }, [hop])
  const at = useMemo(() => new THREE.Vector3(), [])
  const sparkRef = useRef<THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>>(null)
  useFrame(() => {
    const sp = sparkRef.current
    if (!sp) return
    if (!motion || !hop) {
      sp.visible = false
      return
    }
    const run = (performance.now() - started.current) % (TRAIL_SPARK_MS + TRAIL_REST_MS)
    const t = Math.min(1, run / TRAIL_SPARK_MS)
    // Eased, so the spark sets off and lands gently instead of snapping.
    hop.getPoint(t * t * (3 - 2 * t), at)
    const p = sp.geometry.getAttribute('position') as THREE.BufferAttribute
    p.setXYZ(0, at.x, at.y, at.z)
    p.needsUpdate = true
    sp.material.opacity = t < 1 ? 1 : 1 - (run - TRAIL_SPARK_MS) / TRAIL_REST_MS
    sp.visible = true
  })

  return (
    <>
      <primitive object={set.object} />
      <primitive ref={sparkRef} object={spark} />
    </>
  )
}

// ─── Business nodes ──────────────────────────────────────────────────────────

const NODE_VERT = /* glsl */ `
attribute float aSize;
attribute vec3 aColor;
attribute float aIcon;
uniform float uScale;
uniform float uMul;
uniform float uDensity;
uniform float uMinPx;
varying vec3 vColor;
varying float vIcon;
varying float vFog;
varying float vDim;
varying float vPx;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float depth = max(-mv.z, 0.001);
  // A point under a couple of pixels pops on and off as it crosses pixel
  // centres while the camera moves. It keeps a floor size instead, and dims
  // by how much smaller it really is, so it fades out smoothly.
  float px = aSize * uMul * uScale / depth;
  gl_PointSize = max(px, uMinPx);
  vDim = clamp(px / uMinPx, 0.0, 1.0);
  vPx = gl_PointSize;
  vColor = aColor;
  vIcon = aIcon;
  vFog = 1.0 - exp(-uDensity * uDensity * depth * depth);
}
`

const CORE_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uFogColor;
uniform float uCells;
uniform float uPlainPx;
varying vec3 vColor;
varying float vIcon;
varying float vFog;
varying float vDim;
varying float vPx;
void main() {
  // Too small to read, the icon's thin rim and strokes shimmer as it moves,
  // so a small dot is a plain soft disc, blending into the icon as it grows.
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float plainA = 1.0 - smoothstep(max(0.0, 1.0 - 2.0 / vPx), 1.0, d);
  float k = smoothstep(uPlainPx * 0.75, uPlainPx * 1.25, vPx);
  vec4 t = vec4(0.0);
  if (k > 0.0) {
    vec2 uv = vec2((vIcon + gl_PointCoord.x) / uCells, 1.0 - gl_PointCoord.y);
    t = texture2D(uMap, uv);
  }
  float a = mix(plainA, t.a, k);
  if (a < mix(0.02, 0.3, k)) discard;
  vec3 c = vColor * mix(vec3(0.75), t.rgb, k);
  c = mix(c, uFogColor, vFog);
  gl_FragColor = vec4(mix(uFogColor, c, vDim), a);
  #include <colorspace_fragment>
}
`

const GLOW_FRAG = /* glsl */ `
uniform sampler2D uMap;
varying vec3 vColor;
varying float vFog;
varying float vDim;
void main() {
  vec4 t = texture2D(uMap, gl_PointCoord);
  gl_FragColor = vec4(vColor, t.a * 0.16 * (1.0 - vFog) * vDim);
  #include <colorspace_fragment>
}
`

/** A dot never draws smaller than this many CSS pixels; smaller ones dim instead. */
const NODE_MIN_PX = 2.5
/** Under about this many CSS pixels a dot is a plain disc, not its icon. */
const NODE_PLAIN_PX = 9

/** 0 beside the camera, 1 from 44 units away. */
function nearFade(cam: THREE.Vector3, p: Point3): number {
  const d = Math.hypot(cam.x - p.x, cam.y - p.y, cam.z - p.z)
  return THREE.MathUtils.clamp((d - 14) / 30, 0, 1)
}

/**
 * Every business in one draw call: an icon disc per floor, tinted by the
 * color mode, with a soft glow behind it on larger screens.
 */
function Nodes({
  shown,
  colorBy,
  selectedId,
  motion,
  reducedMotion,
  phone,
  textures,
  glass,
  spot,
}: Inner & {
  shown: readonly Shown[]
  textures: Textures
  glass: Glass
  spot: Spotlight | null
}) {
  const { gl, camera, invalidate } = useThree()
  const tight = useContext(Tighten)

  const objects = useMemo(() => {
    const n = shown.length
    const geo = new THREE.BufferGeometry()
    const pos = new Float32Array(n * 3)
    const icon = new Float32Array(n)
    shown.forEach((s, i) => {
      pos.set([s.p.x, s.p.y, s.p.z], i * 3)
      icon[i] = s.b.floorIndex
    })
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('aIcon', new THREE.BufferAttribute(icon, 1))
    geo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(n), 1))
    geo.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(n * 3), 3))

    const uScale = { value: 1 }
    const uMinPx = { value: NODE_MIN_PX }
    const uPlainPx = { value: NODE_PLAIN_PX }
    const uDensity = glass.fog
    const core = new THREE.Points(
      geo,
      new THREE.ShaderMaterial({
        vertexShader: NODE_VERT,
        fragmentShader: CORE_FRAG,
        uniforms: {
          uScale,
          uDensity,
          uMinPx,
          uMul: { value: 2.0 },
          uMap: { value: textures.atlas },
          uFogColor: { value: BG },
          uCells: { value: ATLAS_CELLS },
          uPlainPx,
        },
        transparent: true,
      })
    )
    core.renderOrder = 2
    core.frustumCulled = false
    let glow: THREE.Points | null = null
    if (!phone) {
      glow = new THREE.Points(
        geo,
        new THREE.ShaderMaterial({
          vertexShader: NODE_VERT,
          fragmentShader: GLOW_FRAG,
          uniforms: {
            uScale,
            uDensity,
            uMinPx,
            uMul: { value: 3 },
            uMap: { value: textures.glow },
          },
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      )
      glow.renderOrder = 1
      glow.frustumCulled = false
    }
    return { geo, core, glow, uScale, uMinPx, uPlainPx }
  }, [shown, phone, textures, glass])

  useEffect(
    () => () => {
      objects.geo.dispose()
      ;(objects.core.material as THREE.Material).dispose()
      ;(objects.glow?.material as THREE.Material | undefined)?.dispose()
    },
    [objects]
  )

  // Colors change with the mode or the filters, never per frame.
  useEffect(() => {
    const attr = objects.geo.getAttribute('aColor') as THREE.BufferAttribute
    const c = new THREE.Color()
    shown.forEach((s, i) => {
      c.set(colorForBusiness(s.b, colorBy))
      // Filtered out, or off the pick's chain (ticket 329): the same faded look.
      if (!s.on || (spot && !spot.ids.has(s.b.id))) {
        c.lerp(BG, tight && spot ? OFF_STRING.fade : 0.78)
      }
      attr.setXYZ(i, c.r, c.g, c.b)
    })
    attr.needsUpdate = true
    invalidate()
  }, [objects, shown, colorBy, spot, tight, invalidate])

  // Sizes ease toward their resting size; new nodes grow in from nothing.
  const current = useRef<Map<string, number>>(new Map())
  const buf = useMemo(() => new THREE.Vector2(), [])
  useFrame((_, delta) => {
    const cam = camera as THREE.PerspectiveCamera
    gl.getDrawingBufferSize(buf)
    setUniform(objects.uScale, buf.y / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2)))
    setUniform(objects.uMinPx, NODE_MIN_PX * gl.getPixelRatio())
    setUniform(objects.uPlainPx, NODE_PLAIN_PX * gl.getPixelRatio())

    const attr = objects.geo.getAttribute('aSize') as THREE.BufferAttribute
    const k = reducedMotion ? 1 : 1 - Math.exp(-Math.min(delta, 0.05) * 4)
    const beat = motion ? 1 + Math.sin(performance.now() / 260) * 0.08 : 1
    let moving = false
    shown.forEach((s, i) => {
      const was = current.current.get(s.b.id) ?? 0
      const off = !!spot && !spot.ids.has(s.b.id)
      const target = s.on && !off ? s.size : s.size * (tight && off ? OFF_STRING.size : 0.8)
      const now = was + (target - was) * k
      if (Math.abs(target - now) > 0.002) moving = true
      current.current.set(s.b.id, now)
      // Off the string, a dot shrinks away before it can fill the view (ticket 495).
      const near = tight && off ? nearFade(cam.position, s.p) : 1
      attr.setX(i, (s.b.id === selectedId ? now * beat : now) * near)
    })
    attr.needsUpdate = true
    if (moving && !motion) invalidate()
  })

  return (
    <>
      {objects.glow && <primitive object={objects.glow} />}
      <primitive object={objects.core} />
    </>
  )
}

/** The picked business's ring is at least this far from its middle, in CSS pixels. */
const PICK_RING_PX = 9
/** How much of the `pick` texture's half width the ring's radius takes. */
const PICK_RING_SHARE = 78 / 96

/** A gold ring around You and a white ring around the picked business. */
function Marks({
  shown,
  selectedId,
  ring,
  pick,
}: {
  shown: readonly Shown[]
  selectedId: string | null
  ring: THREE.Texture
  /** Ticket 495: a clearer, closer ring for the picked business. */
  pick: THREE.Texture | null
}) {
  const you = shown.filter((s) => s.b.isYou)
  const sel = selectedId ? shown.find((s) => s.b.id === selectedId) : undefined
  const mark = useRef<THREE.Sprite>(null)
  // The ring around a small dot stays big enough to see (ticket 498).
  useFrame(({ camera, size }) => {
    if (!pick || !sel || !mark.current) return
    const { fov } = camera as THREE.PerspectiveCamera
    const pxPerUnit =
      size.height /
      (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2)) /
      Math.max(camera.position.distanceTo(mark.current.position), 0.1)
    const least = (2 * PICK_RING_PX) / PICK_RING_SHARE / pxPerUnit
    mark.current.scale.setScalar(Math.max(Math.max(sel.size, 0.6) * 3, least))
  })
  return (
    <>
      {you.map((s) => (
        <sprite
          key={s.b.id}
          position={[s.p.x, s.p.y, s.p.z]}
          scale={Math.max(s.size, 0.6) * 3.2}
          renderOrder={3}
        >
          <spriteMaterial
            map={ring}
            color={GOLD_BRIGHT}
            transparent
            depthTest={false}
            depthWrite={false}
          />
        </sprite>
      ))}
      {sel && (
        <sprite
          ref={mark}
          position={[sel.p.x, sel.p.y, sel.p.z]}
          scale={Math.max(sel.size, 0.6) * (pick ? 3 : 4)}
          renderOrder={3}
        >
          <spriteMaterial
            map={pick ?? ring}
            color="#fcfaf4"
            transparent
            depthTest={false}
            depthWrite={false}
          />
        </sprite>
      )}
    </>
  )
}

/**
 * A pink dashed square in every wedge with no business on the list yet. The
 * texture carries the colour, so it reads the same on any floor.
 */
function Gaps({
  gaps,
  selected,
  tex,
  ring,
  phone,
  shape,
  glass,
}: {
  shape: SiloShape
  gaps: readonly SiloGap[]
  selected: SiloGap | null
  tex: THREE.Texture
  ring: THREE.Texture
  phone: boolean
  glass: Glass
}) {
  const tight = useContext(Tighten)
  const squares = useRef<THREE.Group>(null)
  // The squares dim with everything else around a string (ticket 495).
  useFrame(() => {
    if (!tight || !squares.current) return
    const opacity = 0.95 * Math.min(1, glass.quiet.value / QUIET.rest)
    for (const o of squares.current.children) {
      if (o instanceof THREE.Sprite) o.material.opacity = opacity
    }
  })
  const base = phone ? GAP_SIZE * 0.7 : GAP_SIZE
  const isSel = (g: SiloGap) =>
    !!selected && selected.familyIndex === g.familyIndex && selected.floorIndex === g.floorIndex
  return (
    <>
      <group ref={squares}>
        {gaps.map((g) => {
          const c = gapPoint(g, shape)
          const on = isSel(g)
          return (
            <sprite
              key={`${g.familyIndex}:${g.floorIndex}`}
              position={[c.x, c.y, c.z]}
              scale={on ? base * 1.35 : base}
              renderOrder={2}
            >
              <spriteMaterial map={tex} transparent opacity={0.95} depthWrite={false} />
            </sprite>
          )
        })}
      </group>
      {selected && (
        <sprite
          position={(() => {
            const c = gapPoint(selected, shape)
            return [c.x, c.y, c.z] as [number, number, number]
          })()}
          scale={base * 2}
          renderOrder={3}
        >
          <spriteMaterial
            map={ring}
            color="#fcfaf4"
            transparent
            depthTest={false}
            depthWrite={false}
          />
        </sprite>
      )}
    </>
  )
}

// ─── DOM tags ────────────────────────────────────────────────────────────────

const LABEL_MAX = { desk: 10, phone: 7 }
/** A dot this many pixels across or bigger can carry its name. */
const LABEL_MIN_PX = { desk: 9, phone: 8 }
/** The next stop up and down count as this big, so their names win (ticket 497). */
const NEXT_STOP_PX = 99
/** Gap labels show once the camera is this close to the square. */
const GAP_LABEL_DIST = 150
/** The plate radius GAP_LABEL_DIST was tuned on; a wider tower reaches further. */
const GAP_LABEL_R = 42
const HUD_SELECTORS = '.hud > *, .ctx, .dock, .silo-tag, .silo-hint'
/** Ticket 497: the round buttons float above the dock's own box on a phone. */
const HUD_SELECTORS_TIGHT = `${HUD_SELECTORS}, .dock .tools > *, .dock > button, .ps-bar, .silo-enter`

/** How often the names are chosen while the camera moves. */
const LABEL_PICK_MS = 100
const LABEL_H = 34
/** A label's padding, border and dot, for a name not measured yet. */
const LABEL_CHROME_PX = 36
const LABEL_CHAR_PX = 6.5

/** One label element and what it last showed, so a still camera writes nothing. */
interface LabelSlot {
  id: string | null
  filled: string | null
  l: number
  t: number
  on: boolean
  offAt: number
}

const newSlot = (): LabelSlot => ({ id: null, filled: null, l: NaN, t: NaN, on: false, offAt: 0 })

function newLabelState() {
  return {
    slots: [] as LabelSlot[],
    gapSlots: [] as LabelSlot[],
    widths: new Map<string, number>(),
    height: LABEL_H,
    since: new Map<string, number>() as ReadonlyMap<string, number>,
    boxes: [] as LabelBox[],
    /** The boxes without the scene's own name tags. */
    controls: [] as LabelBox[],
    frame: 0,
    pickedAt: -Infinity,
    stale: true,
    // The view the labels were last placed for.
    pos: new THREE.Vector3(NaN, NaN, NaN),
    quat: new THREE.Quaternion(),
    shiftX: 0,
    shiftY: 0,
    w: 0,
    h: 0,
    shown: null as readonly Shown[] | null,
    hovered: null as string | null,
    selected: null as string | null,
    gap: null as SiloGap | null,
    spot: null as Spotlight | null,
  }
}

type LabelState = ReturnType<typeof newLabelState>

/** True when the camera has moved enough to show. Small drift adds up and still counts. */
function cameraMoved(camera: THREE.Camera, st: LabelState): boolean {
  const slid = (camera as THREE.PerspectiveCamera).view
  const shiftX = slid?.enabled ? slid.offsetX : 0
  const shiftY = slid?.enabled ? slid.offsetY : 0
  const same =
    camera.position.distanceToSquared(st.pos) < 1e-6 &&
    1 - Math.abs(camera.quaternion.dot(st.quat)) < 1e-9 &&
    Math.abs(shiftX - st.shiftX) < 0.1 &&
    Math.abs(shiftY - st.shiftY) < 0.1
  if (same) return false
  st.shiftX = shiftX
  st.shiftY = shiftY
  st.pos.copy(camera.position)
  st.quat.copy(camera.quaternion)
  return true
}

const sameBoxes = (a: readonly LabelBox[], b: readonly LabelBox[]) =>
  a.length === b.length &&
  a.every((x, i) => {
    const y = b[i]!
    return (
      Math.abs(x.l - y.l) < 1 &&
      Math.abs(x.t - y.t) < 1 &&
      Math.abs(x.r - y.r) < 1 &&
      Math.abs(x.b - y.b) < 1
    )
  })

function Tags({
  shown,
  hoveredId,
  selectedId,
  hoverTagRef,
  youTagRef,
  labelsRef,
  gapLabelsRef,
  gaps,
  selectedGap,
  phone,
  shape,
  spot,
  string,
}: Inner & { shown: readonly Shown[]; spot: Spotlight | null }) {
  const { camera, size, gl, invalidate } = useThree()
  const tight = useContext(Tighten)
  const tagged = hoveredId ?? selectedId
  const hover = tagged ? shown.find((s) => s.b.id === tagged) : undefined
  const you = shown.find((s) => s.b.isYou)

  const byId = useMemo(() => new Map(shown.map((s) => [s.b.id, s])), [shown])
  const labels = useRef(newLabelState())

  useFrame(() => {
    const st = labels.current
    const now = performance.now()
    const resized = st.w !== size.width || st.h !== size.height
    if (resized) {
      st.w = size.width
      st.h = size.height
      st.widths.clear()
    }
    const moved = cameraMoved(camera, st) || resized
    const changed =
      st.shown !== shown ||
      st.hovered !== hoveredId ||
      st.selected !== selectedId ||
      st.gap !== selectedGap ||
      st.spot !== spot
    if (changed) {
      // Names on a string wrap instead of cutting off, so they measure anew (497).
      if (tight && !spot !== !st.spot) {
        st.widths.clear()
        st.height = LABEL_H
      }
      st.shown = shown
      st.hovered = hoveredId
      st.selected = selectedId
      st.gap = selectedGap
      st.spot = spot
    }
    if (moved || changed) st.stale = true

    // The HUD panels, in canvas pixels. Labels never sit under them.
    const due = () => (st.stale || st.since.size > 0) && now - st.pickedAt >= LABEL_PICK_MS
    if (due() || st.frame++ % 20 === 0) {
      const root = gl.domElement.closest('.silo')
      const c = gl.domElement.getBoundingClientRect()
      const controls: LabelBox[] = []
      const boxes = root
        ? Array.from(root.querySelectorAll<HTMLElement>(tight ? HUD_SELECTORS_TIGHT : HUD_SELECTORS))
            .filter((el) => !el.hidden && el.offsetParent !== null)
            .map((el) => {
              const r = el.getBoundingClientRect()
              const box = {
                l: r.left - c.left,
                t: r.top - c.top,
                r: r.right - c.left,
                b: r.bottom - c.top,
              }
              if (!el.classList.contains('silo-tag')) controls.push(box)
              return box
            })
            .filter((b) => b.r > b.l && b.b > b.t)
        : []
      // The phone stage hangs over the band's top edge and the sideways stage
      // under its bottom edge, where nothing shows.
      const band = root?.getBoundingClientRect()
      const hung = band ? band.top - c.top : 0
      if (hung > 0) boxes.push({ l: 0, t: 0, r: c.width, b: hung })
      const under = band ? c.bottom - band.bottom : 0
      if (under > 0) boxes.push({ l: 0, t: c.height - under, r: c.width, b: c.height })
      if (!sameBoxes(boxes, st.boxes)) {
        st.boxes = boxes
        st.controls = controls
        st.stale = true
      }
    }

    const fov = (camera as THREE.PerspectiveCamera).fov ?? 60
    const kpx = size.height / 2 / Math.tan(THREE.MathUtils.degToRad(fov) / 2)
    const toScreen = (p: Point3) => {
      projected.set(p.x, p.y, p.z).project(camera)
      if (projected.z > 1 || projected.z < -1) return null
      return { x: ((projected.x + 1) / 2) * size.width, y: ((1 - projected.y) / 2) * size.height }
    }
    const inView = (x: number, y: number) => x > 0 && x < size.width && y > 0 && y < size.height
    const dotAt = (s: Shown) => {
      const at = toScreen(s.p)
      if (!at) return null
      worldTmp.set(s.p.x, s.p.y, s.p.z)
      const pr = (s.size * kpx) / Math.max(camera.position.distanceTo(worldTmp), 0.1)
      return { ...at, pr, top: at.y + Math.max(pr, 4) + 6 }
    }
    const pool = labelsRef?.current?.children
    const gapEls = gapLabelsRef?.current?.children
    const pick = due()

    if (pick) {
      st.stale = moved
      st.pickedAt = now
      const taken: LabelBox[] = [...st.boxes]

      // Business names: the biggest dots on screen, never on top of each other.
      if (pool) {
        const maxW = phone ? 160 : 220
        const minPx = phone ? LABEL_MIN_PX.phone : LABEL_MIN_PX.desk
        const skip = new Set([hoveredId, selectedId].filter(Boolean))
        const candidates: LabelCandidate[] = []
        for (const s of shown) {
          if (!s.on || s.b.isYou || skip.has(s.b.id)) continue
          // A pick names only its own chain; the dimmed dots stay unnamed (ticket 329).
          if (spot && !spot.ids.has(s.b.id)) continue
          const at = dotAt(s)
          // The stops either side of this one always get their names.
          const near = !!string?.nearIds.includes(s.b.id)
          if (!at || (!near && at.pr < minPx * LABEL_KEEP) || !inView(at.x, at.y)) continue
          const w =
            st.widths.get(s.b.id) ??
            Math.min(maxW, LABEL_CHROME_PX + LABEL_CHAR_PX * businessDisplayName(s.b).length)
          candidates.push({ id: s.b.id, x: at.x, top: at.top, size: near ? NEXT_STOP_PX : at.pr, w, h: st.height })
        }
        while (st.slots.length < pool.length) {
          pool[st.slots.length]?.classList.remove('on')
          st.slots.push(newSlot())
        }
        const next = pickLabels({
          candidates,
          held: st.slots.flatMap((slot) => (slot.id ? [slot.id] : [])),
          since: st.since,
          blocked: st.boxes,
          now,
          max: phone ? LABEL_MAX.phone : LABEL_MAX.desk,
          minPx,
          stageW: size.width,
          stageH: size.height,
        })
        st.since = next.since
        taken.push(...next.boxes)

        const keep = new Set(next.ids)
        st.slots.forEach((slot, i) => {
          const el = pool[i]
          if (!slot.id || keep.has(slot.id) || !(el instanceof HTMLElement)) return
          slot.id = null
          slot.offAt = now
          toggleLabel(el, slot, false)
        })
        for (const id of next.ids) {
          if (st.slots.some((slot) => slot.id === id)) continue
          const s = byId.get(id)
          const free = st.slots.filter((slot) => !slot.id)
          const slot =
            free.find((x) => x.filled === id) ??
            free.reduce<LabelSlot | null>((a, x) => (!a || x.offAt < a.offAt ? x : a), null)
          const el = slot ? pool[st.slots.indexOf(slot)] : null
          if (!s || !slot || !(el instanceof HTMLElement)) continue
          slot.id = id
          if (slot.filled !== id) {
            slot.filled = id
            fillLabel(
              el,
              businessDisplayName(s.b),
              CATEGORY_FAMILIES[s.b.familyIndex]?.name ?? '',
              familyColor(s.b.familyIndex)
            )
          }
          // A real width only ever arrives once, so one more pick settles it.
          // Hidden names (Whole String) have none yet, so they wait their turn.
          if (!st.widths.has(id) && el.offsetWidth > 0) {
            st.widths.set(id, el.offsetWidth)
            st.height = Math.max(tight && spot ? st.height : 0, el.offsetHeight || LABEL_H)
            st.stale = true
          }
        }
      }

      // Gap labels: only up close, so the top view stays calm.
      if (gapEls) {
        gaps.forEach((g, i) => {
          const el = gapEls[i]
          if (!(el instanceof HTMLElement)) return
          const slot = (st.gapSlots[i] ??= newSlot())
          // Off the string, so not named (ticket 495).
          if (tight && spot) return toggleLabel(el, slot, false)
          const c = gapPoint(g, shape)
          worldTmp.set(c.x, c.y, c.z)
          const reach = GAP_LABEL_DIST * (shape.R / GAP_LABEL_R) * (slot.on ? 1.1 : 1)
          const near = camera.position.distanceTo(worldTmp) < reach
          const picked =
            !!selectedGap &&
            selectedGap.familyIndex === g.familyIndex &&
            selectedGap.floorIndex === g.floorIndex
          const at = near || picked ? toScreen(c) : null
          if (!at || !inView(at.x, at.y)) {
            toggleLabel(el, slot, false)
            return
          }
          const key = `gap:${g.familyIndex}:${g.floorIndex}`
          if (!st.widths.has(key)) {
            st.widths.set(key, el.offsetWidth)
            st.height = Math.max(st.height, el.offsetHeight)
          }
          const w = st.widths.get(key) ?? 0
          // The same clamps the label lands on, or the box and the label disagree.
          const l = clampLabelPos(at.x - w / 2, w, size.width)
          const top = clampLabelPos(at.y + 16, st.height, size.height)
          const box = { l, t: top, r: l + w, b: top + st.height }
          if (!picked && taken.some((t) => overlaps(t, box))) {
            toggleLabel(el, slot, false)
            return
          }
          taken.push(box)
          toggleLabel(el, slot, true)
        })
      }
    }

    // Labels ride with the camera between picks. A still camera writes nothing.
    if (moved || pick) {
      st.slots.forEach((slot, i) => {
        const el = pool?.[i]
        const s = slot.id ? byId.get(slot.id) : undefined
        if (!s || !(el instanceof HTMLElement)) return
        const at = dotAt(s)
        if (!at) return
        const w = st.widths.get(s.b.id) ?? el.offsetWidth
        if (w > 0) st.widths.set(s.b.id, w)
        const l = snapLabelPos(at.x - w / 2, w, size.width, slot.l)
        const t = snapLabelPos(at.top, st.height, size.height, slot.t)
        moveLabel(el, slot, l, t)
        // On a string, a name that rides under a control goes at once.
        const box = { l, t, r: l + w, b: t + st.height }
        const under = tight && !!spot && st.boxes.some((x) => overlaps(x, box))
        toggleLabel(el, slot, !under)
      })
      gaps.forEach((g, i) => {
        const el = gapEls?.[i]
        const slot = st.gapSlots[i]
        if (!slot?.on || !(el instanceof HTMLElement)) return
        const at = toScreen(gapPoint(g, shape))
        if (!at) return
        const w = st.widths.get(`gap:${g.familyIndex}:${g.floorIndex}`) ?? el.offsetWidth
        moveLabel(
          el,
          slot,
          snapLabelPos(at.x - w / 2, w, size.width, slot.l),
          snapLabelPos(at.y + 16, st.height, size.height, slot.t)
        )
      })
    }

    const place = (
      el: Element | null | undefined,
      p: Point3 | undefined,
      lift: number,
      anchor: string
    ) => {
      if (!(el instanceof HTMLElement)) return
      if (!p) {
        el.hidden = true
        return
      }
      projected.set(p.x, p.y, p.z).project(camera)
      if (projected.z > 1 || projected.z < -1) {
        el.hidden = true
        return
      }
      el.hidden = false
      let x = ((projected.x + 1) / 2) * size.width
      const y = ((1 - projected.y) / 2) * size.height
      if (tight && phone) {
        const half = el.offsetWidth / 2
        const box = { l: x - half, t: y - lift - el.offsetHeight, r: x + half, b: y - lift }
        x += slideClear(box, st.controls, size.width)
      }
      el.style.transform = `${anchor} translate(${x.toFixed(1)}px, ${(y - lift).toFixed(1)}px)`
    }
    if (moved || changed || (tight && pick)) {
      place(
        hoverTagRef.current,
        hover && !hover.b.isYou ? hover.p : undefined,
        18,
        'translate(-50%, -100%)'
      )
      place(youTagRef.current, you?.p, 22, 'translate(-50%, -100%)')
    }

    // Without an ambient loop, nothing else asks for the frame that finishes a pick.
    if (st.stale || st.since.size > 0) invalidate()
  })

  return null
}
