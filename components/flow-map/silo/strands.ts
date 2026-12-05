/**
 * Ticket 319: the strand looks for the Collective, built on the arrays from
 * strand-geometry.ts.
 *
 * - Today: three's own fat lines, exactly as before.
 * - B Current: a thin bright centre with a tight glow built into the strand
 *   (so phones, which have no bloom, get it too), and soft light drifting
 *   along it the way the money goes.
 * - D Ribbon: a flat band turning round the curve; its edges catch the light
 *   as the view moves. A faint thread runs down its middle, so a far ribbon
 *   (thinner than a pixel) still reads as a line instead of breaking up.
 *
 * The glow stays inside each strand, never across the screen (no haze, founder
 * 2026-11-21). Speeds, widths and spacing are the same on every strand, so
 * nothing hints at an amount (ticket 250). The clock is the glass clock, which
 * only runs while the motion is on, so reduced motion is a still frame.
 */

import * as THREE from 'three'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js'

import { lineData, ribbonData, type LineData, type StrandSpec } from './strand-geometry'
import type { StrandLook } from './strand-looks'

export type { StrandLook } from './strand-looks'

/**
 * What a set of strands is for. Each keeps today's relative weight: a supply
 * line is lighter than a shopper's, the trail is the heaviest.
 */
export type StrandRole = 'link' | 'supply' | 'trail' | 'pending' | 'draw'

/** Today's widths in CSS pixels. The new looks scale from these. */
const TODAY_WIDTH: Record<StrandRole, number> = {
  link: 1.5,
  supply: 1.3,
  trail: 2.8,
  pending: 1.5,
  draw: 2.6,
}

/** The reader's pending line: dashed, in scene units along the curve. */
const DASH = 1.4
const GAP = 1.0
const PENDING_OPACITY = 0.85

/** B Current: light drifts this far apart, at this many scene units a second. */
const FLOW_SPACING = 13
const FLOW_SPEED = 4

export interface StrandSetOptions {
  role: StrandRole
  /** Pieces per curve. */
  segments: number
  /** The glass clock in seconds. Moves only while the motion is on. */
  time: { value: number }
}

// ─── Shaders ─────────────────────────────────────────────────────────────────

/**
 * A screen-space strand: three's fat-line maths (width in CSS pixels at any
 * angle) without the round end caps, which would stack into beads under
 * additive blending at every joint.
 */
const LINE_VERT = /* glsl */ `
  #include <common>
  #include <fog_pars_vertex>

  uniform float linewidth;
  uniform vec2 resolution;

  attribute vec3 instanceStart;
  attribute vec3 instanceEnd;
  attribute vec3 instanceColorStart;
  attribute vec3 instanceColorEnd;
  attribute vec4 instanceAlong;
  attribute float instanceSeed;

  varying vec3 vStrandColor;
  varying float vAcross;
  varying float vT;
  varying float vDist;
  varying float vSeed;

  void trimSegment(const in vec4 start, inout vec4 end) {
    float a = projectionMatrix[2][2];
    float b = projectionMatrix[3][2];
    float nearEstimate = -0.5 * b / a;
    float alpha = (nearEstimate - start.z) / (end.z - start.z);
    end.xyz = mix(start.xyz, end.xyz, alpha);
  }

  float taper(float t) {
    #ifdef TAPER
      return mix(0.45, 1.0, smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.88, 1.0, t)));
    #else
      return 1.0;
    #endif
  }

  void main() {
    bool atEnd = position.y > 0.5;
    vStrandColor = atEnd ? instanceColorEnd : instanceColorStart;
    vT = atEnd ? instanceAlong.y : instanceAlong.x;
    vDist = atEnd ? instanceAlong.w : instanceAlong.z;
    vSeed = instanceSeed;
    vAcross = position.x < 0.0 ? -1.0 : 1.0;

    float aspect = resolution.x / resolution.y;
    vec4 start = modelViewMatrix * vec4(instanceStart, 1.0);
    vec4 end = modelViewMatrix * vec4(instanceEnd, 1.0);

    bool perspective = (projectionMatrix[2][3] == -1.0);
    if (perspective) {
      if (start.z < 0.0 && end.z >= 0.0) {
        trimSegment(start, end);
      } else if (end.z < 0.0 && start.z >= 0.0) {
        trimSegment(end, start);
      }
    }

    vec4 clipStart = projectionMatrix * start;
    vec4 clipEnd = projectionMatrix * end;
    vec2 dir = clipEnd.xy / clipEnd.w - clipStart.xy / clipStart.w;
    dir.x *= aspect;
    dir = normalize(dir);

    vec2 offset = vec2(dir.y, -dir.x);
    offset.x /= aspect;
    if (position.x < 0.0) offset *= -1.0;
    offset *= linewidth * taper(vT);
    offset /= resolution.y;

    vec4 clip = atEnd ? clipEnd : clipStart;
    offset *= clip.w;
    clip.xy += offset;
    gl_Position = clip;

    vec4 mvPosition = atEnd ? end : start;
    #include <fog_vertex>
  }
`

/** Fog fades an additive strand out; tinting it toward the background would add a brown haze. */
const FOG_FADE = /* glsl */ `
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      a *= exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      a *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
    #endif
  #endif
`

const LINE_FRAG = /* glsl */ `
  uniform float opacity;
  uniform float uTime;
  uniform float uReveal;
  uniform float uCore;
  uniform float uHalo;
  uniform float uHaloK;
  uniform float uGain;
  #ifdef DASHED
    uniform float uDash;
    uniform float uGap;
  #endif

  varying vec3 vStrandColor;
  varying float vAcross;
  varying float vT;
  varying float vDist;
  varying float vSeed;

  #include <common>
  #include <fog_pars_fragment>

  void main() {
    if (vT > uReveal) discard;
    #ifdef DASHED
      if (mod(vDist, uDash + uGap) > uDash) discard;
    #endif

    float x = vAcross;
    float core = exp(-(x * x) / (uCore * uCore));
    float halo = uHaloK * exp(-(x * x) / (uHalo * uHalo));

    float lift = 1.0;
    #ifdef FLOW
      // A soft band with a brighter leading edge, moving from t = 0 to t = 1.
      float f = fract(vDist / ${FLOW_SPACING.toFixed(1)} - uTime * ${(FLOW_SPEED / FLOW_SPACING).toFixed(4)} + vSeed);
      float band = smoothstep(0.35, 0.9, f);
      band = band * band * (1.0 - smoothstep(0.9, 0.96, f));
      lift = 0.6 + 1.8 * band;
    #endif

    float a = (core + halo) * lift * uGain * opacity;
    ${FOG_FADE}
    gl_FragColor = vec4(vStrandColor, min(a, 1.0));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const RIBBON_VERT = /* glsl */ `
  #include <common>
  #include <fog_pars_vertex>

  attribute vec3 aColor;
  attribute vec2 aAlong;
  attribute float aSide;

  varying vec3 vStrandColor;
  varying vec3 vNormalW;
  varying vec3 vViewW;
  varying float vT;
  varying float vDist;
  varying float vSide;

  void main() {
    vStrandColor = aColor;
    vT = aAlong.x;
    vDist = aAlong.y;
    vSide = aSide;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vViewW = cameraPosition - world.xyz;
    vec4 mvPosition = viewMatrix * world;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

const RIBBON_FRAG = /* glsl */ `
  uniform float opacity;
  uniform float uReveal;
  uniform float uGain;

  varying vec3 vStrandColor;
  varying vec3 vNormalW;
  varying vec3 vViewW;
  varying float vT;
  varying float vDist;
  varying float vSide;

  #include <common>
  #include <fog_pars_fragment>

  void main() {
    if (vT > uReveal) discard;

    vec3 v = normalize(vViewW);
    float facing = abs(dot(normalize(vNormalW), v));
    // Light gathers where the band turns side-on, like silk catching a lamp.
    float fres = pow(1.0 - facing, 3.0);
    float s = abs(vSide);
    float dw = fwidth(vSide);
    float aa = 1.0 - smoothstep(1.0 - 1.5 * dw, 1.0, s);
    // Narrower than about a pixel and a half: fade rather than shimmer.
    float thin = clamp((2.0 / max(dw, 1e-4)) / 1.5, 0.25, 1.0);
    float edge = smoothstep(0.6, 0.95, s);

    float fill = 0.22 + 0.3 * facing;
    float sheen = 0.9 * fres + 0.55 * edge;
    float lum = dot(vStrandColor, vec3(0.2126, 0.7152, 0.0722));
    // A pale warm lift on the light, kept in proportion to the strand's own colour.
    vec3 pearl = vStrandColor * 1.15 + vec3(1.0, 0.93, 0.8) * lum * 0.45;
    vec3 col = vStrandColor * fill + pearl * sheen;

    float a = aa * thin * uGain * opacity;
    ${FOG_FADE}
    gl_FragColor = vec4(col, min(a, 1.0));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

// ─── Materials ───────────────────────────────────────────────────────────────

interface LineLook {
  /** Radius of the bright centre, CSS pixels, at today's weight. */
  core: number
  /** Radius of the glow, CSS pixels. */
  halo: number
  haloK: number
  gain: number
}

const CURRENT_LINE: LineLook = { core: 0.8, halo: 2.1, haloK: 0.32, gain: 0.85 }
const PENDING_LINE: LineLook = { core: 0.8, halo: 2.0, haloK: 0.3, gain: 1 }
/** D Ribbon's thread: just enough to hold a far ribbon together. */
const SPINE_LINE: LineLook = { core: 0.6, halo: 1.5, haloK: 0.28, gain: 0.7 }

/** The glow fades out well inside the quad: e^-(2.4^2) is under 1%. */
const QUAD_REACH = 2.4

function strandLineMaterial(look: 'current' | 'spine', role: StrandRole) {
  const pending = role === 'pending'
  const spec = pending ? PENDING_LINE : look === 'current' ? CURRENT_LINE : SPINE_LINE
  const weight = TODAY_WIDTH[role] / TODAY_WIDTH.link
  const core = spec.core * weight
  const halo = spec.halo * weight
  const width = 2 * halo * QUAD_REACH
  const moving = role === 'link' || role === 'supply' || role === 'trail'
  const defines: Record<string, string> = {}
  if (!pending) defines.TAPER = ''
  if (pending) defines.DASHED = ''
  if (moving && look === 'current') defines.FLOW = ''
  return new THREE.ShaderMaterial({
    defines,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        linewidth: { value: width },
        resolution: { value: new THREE.Vector2(1, 1) },
        opacity: { value: pending ? PENDING_OPACITY : 1 },
        uReveal: { value: 1 },
        uCore: { value: core / (width / 2) },
        uHalo: { value: halo / (width / 2) },
        uHaloK: { value: spec.haloK },
        uGain: { value: spec.gain },
        uDash: { value: DASH },
        uGap: { value: GAP },
      },
    ]),
    vertexShader: LINE_VERT,
    fragmentShader: LINE_FRAG,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: true,
  })
}

/** Ribbon width against a shopper's line. */
const RIBBON_WEIGHT: Record<Exclude<StrandRole, 'pending'>, number> = {
  link: 1,
  supply: 0.8,
  trail: 1.35,
  draw: 1.25,
}

function ribbonMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        opacity: { value: 1 },
        uReveal: { value: 1 },
        uGain: { value: 1 },
      },
    ]),
    vertexShader: RIBBON_VERT,
    fragmentShader: RIBBON_FRAG,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: true,
  })
}

// ─── Geometry ────────────────────────────────────────────────────────────────

function lineGeometry(d: LineData) {
  const geo = new LineSegmentsGeometry()
  if (d.count === 0) return geo
  geo.setPositions(d.positions)
  geo.setColors(d.colors)
  geo.setAttribute('instanceAlong', new THREE.InstancedBufferAttribute(d.along, 4))
  geo.setAttribute('instanceSeed', new THREE.InstancedBufferAttribute(d.seeds, 1))
  return geo
}

function ribbonGeometry(specs: readonly StrandSpec[], segments: number, weight: number) {
  const d = ribbonData(specs, segments, undefined, weight)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(d.positions, 3))
  geo.setAttribute('normal', new THREE.BufferAttribute(d.normals, 3))
  geo.setAttribute('aColor', new THREE.BufferAttribute(d.colors, 3))
  geo.setAttribute('aAlong', new THREE.BufferAttribute(d.along, 2))
  geo.setAttribute('aSide', new THREE.BufferAttribute(d.side, 1))
  geo.setIndex(new THREE.BufferAttribute(d.index, 1))
  return geo
}

// ─── The set ─────────────────────────────────────────────────────────────────

type Kind = 'today' | 'line' | 'ribbon'

function kindFor(look: StrandLook, role: StrandRole): Kind {
  if (look === 'today') return 'today'
  if (role === 'pending' || look !== 'ribbon') return 'line'
  return 'ribbon'
}

/**
 * One set of strands drawn in one call (two for a ribbon: the band and its
 * thread), in any look. Callers fill it with curves and colours, and can show
 * only the first part of each strand (an arrival growing in) or fade it,
 * without caring which look is on.
 */
export class StrandSet {
  /** What goes in the scene. */
  readonly object: THREE.Object3D
  private readonly main: THREE.Mesh | LineSegments2
  /** D Ribbon's thread down the middle. */
  private readonly spine: THREE.Mesh | null = null
  private readonly kind: Kind
  private readonly opts: StrandSetOptions
  /** Segments in the last fill, for Today's reveal. */
  private count = 0

  constructor(look: StrandLook, opts: StrandSetOptions, specs: readonly StrandSpec[] = []) {
    this.opts = opts
    this.kind = kindFor(look, opts.role)
    if (this.kind === 'today') {
      const mat = new LineMaterial({
        vertexColors: true,
        linewidth: TODAY_WIDTH[opts.role],
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        ...(opts.role === 'pending'
          ? { dashed: true, dashSize: DASH, gapSize: GAP, opacity: PENDING_OPACITY }
          : {}),
      })
      mat.fog = true
      this.main = new LineSegments2(new LineSegmentsGeometry(), mat)
      this.object = this.main
    } else if (this.kind === 'line') {
      const mat = strandLineMaterial('current', opts.role)
      // Shared, so the strands move with the glass clock without a per-frame write.
      mat.uniforms.uTime = opts.time
      this.main = new THREE.Mesh(new LineSegmentsGeometry(), mat)
      this.object = this.main
    } else {
      this.main = new THREE.Mesh(new THREE.BufferGeometry(), ribbonMaterial())
      const thread = strandLineMaterial('spine', opts.role)
      thread.uniforms.uTime = opts.time
      this.spine = new THREE.Mesh(new LineSegmentsGeometry(), thread)
      this.spine.frustumCulled = false
      const group = new THREE.Group()
      group.add(this.spine, this.main)
      this.object = group
    }
    this.main.frustumCulled = false
    this.setStrands(specs)
  }

  /** The shader materials to drive reveal and fade on (none for Today). */
  private shaders(): THREE.ShaderMaterial[] {
    if (this.kind === 'today') return []
    const out = [this.main.material as THREE.ShaderMaterial]
    if (this.spine) out.push(this.spine.material as THREE.ShaderMaterial)
    return out
  }

  /** Replaces every strand. Cheap enough for a handful; the big sets rebuild only on data changes. */
  setStrands(specs: readonly StrandSpec[]) {
    const { segments, role } = this.opts
    const old = this.main.geometry
    if (this.kind === 'ribbon') {
      const weight = RIBBON_WEIGHT[role === 'pending' ? 'link' : role]
      ;(this.main as THREE.Mesh).geometry = ribbonGeometry(specs, segments, weight)
      const oldSpine = this.spine!.geometry
      this.spine!.geometry = lineGeometry(lineData(specs, segments))
      oldSpine.dispose()
      this.count = specs.length * segments
    } else {
      const d = lineData(specs, segments)
      this.count = d.count
      if (this.kind === 'today') {
        const geo = new LineSegmentsGeometry()
        if (d.count > 0) {
          geo.setPositions(d.positions)
          geo.setColors(d.colors)
        }
        ;(this.main as LineSegments2).geometry = geo
        if (role === 'pending' && d.count > 0) (this.main as LineSegments2).computeLineDistances()
      } else {
        ;(this.main as THREE.Mesh).geometry = lineGeometry(d)
      }
    }
    old.dispose()
    this.object.visible = this.count > 0
  }

  /** Fat lines size themselves against the canvas, in CSS pixels. */
  setResolution(width: number, height: number) {
    const mat = this.main.material
    if (mat instanceof LineMaterial) mat.resolution.set(width, height)
    else if (this.kind === 'line') (mat as THREE.ShaderMaterial).uniforms.resolution!.value.set(width, height)
    if (this.spine) (this.spine.material as THREE.ShaderMaterial).uniforms.resolution!.value.set(width, height)
  }

  /** Shows each strand from its start up to `t` (0 to 1). Today's lines can only do this for one strand. */
  setReveal(t: number) {
    if (this.kind === 'today') {
      const geo = this.main.geometry as LineSegmentsGeometry
      geo.instanceCount = Math.max(1, Math.round(t * this.count))
      return
    }
    for (const m of this.shaders()) m.uniforms.uReveal!.value = t
  }

  setOpacity(o: number) {
    const mat = this.main.material
    if (mat instanceof LineMaterial) mat.opacity = o
    for (const m of this.shaders()) m.uniforms.opacity!.value = o
  }

  setVisible(on: boolean) {
    this.object.visible = on && this.count > 0
  }

  dispose() {
    this.main.geometry.dispose()
    ;(this.main.material as THREE.Material).dispose()
    if (this.spine) {
      this.spine.geometry.dispose()
      ;(this.spine.material as THREE.Material).dispose()
    }
  }
}
