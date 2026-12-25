/**
 * Ticket 319: the Collective's strands, built on the arrays from
 * strand-geometry.ts. The founder picked B Current (2026-12-05): a thin bright
 * centre with a tight glow built into the strand (so phones, which have no
 * bloom, get it too), and soft light drifting along it the way the money goes.
 *
 * The glow stays inside each strand, never across the screen (no haze, founder
 * 2026-11-21). Speeds, widths and spacing are the same on every strand, so
 * nothing hints at an amount (ticket 250). The clock is the glass clock, which
 * only runs while the motion is on, so reduced motion is a still frame.
 */

import * as THREE from 'three'
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js'

import { lineData, type LineData, type StrandSpec } from './strand-geometry'

/**
 * What a set of strands is for. Each keeps today's relative weight: a supply
 * line is lighter than a shopper's, the trail is the heaviest.
 */
export type StrandRole = 'link' | 'supply' | 'trail' | 'pending' | 'draw'

/** Each role's weight in CSS pixels (the old flat widths); the glow scales from these. */
const ROLE_WIDTH: Record<StrandRole, number> = {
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

/** Light drifts this far apart, at this many scene units a second. */
const FLOW_SPACING = 13
const FLOW_SPEED = 4

export interface StrandSetOptions {
  role: StrandRole
  /** Pieces per curve. */
  segments: number
  /** The glass clock in seconds. Moves only while the motion is on. */
  time: { value: number }
  /**
   * Ticket 494: cooler light. Lines that cross show the brightest one instead
   * of the sum, start soft where a family's lines leave from one point, and
   * carry a gentler moving light. The reader's pending line never changes.
   */
  cool?: boolean
}

/** How bright a cooler strand starts, and its moving light's floor and lift (ticket 494). */
const COOL_START = 0.35
const COOL_LIFT_BASE = 0.8
const COOL_LIFT_PEAK = 0.6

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
  #ifdef COOL
    uniform float uStart;
  #endif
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
      #ifdef COOL
        lift = ${COOL_LIFT_BASE.toFixed(2)} + ${COOL_LIFT_PEAK.toFixed(2)} * band;
      #else
        lift = 0.6 + 1.8 * band;
      #endif
    #endif

    float a = (core + halo) * lift * uGain * opacity;
    #ifdef COOL
      a *= mix(uStart, 1.0, smoothstep(0.0, 0.3, vT));
    #endif
    ${FOG_FADE}
    gl_FragColor = vec4(vStrandColor, min(a, 1.0));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #ifdef COOL
      // The brighter-of-two blend ignores alpha, so the fade goes into the colour.
      gl_FragColor = vec4(gl_FragColor.rgb * gl_FragColor.a, gl_FragColor.a);
    #endif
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

/** The glow fades out well inside the quad: e^-(2.4^2) is under 1%. */
const QUAD_REACH = 2.4

function strandLineMaterial(role: StrandRole, coolLight: boolean) {
  const pending = role === 'pending'
  const cool = coolLight && !pending
  const spec = pending ? PENDING_LINE : CURRENT_LINE
  const weight = ROLE_WIDTH[role] / ROLE_WIDTH.link
  const core = spec.core * weight
  const halo = spec.halo * weight
  const width = 2 * halo * QUAD_REACH
  const moving = role === 'link' || role === 'supply' || role === 'trail'
  const defines: Record<string, string> = {}
  if (!pending) defines.TAPER = ''
  if (pending) defines.DASHED = ''
  if (moving) defines.FLOW = ''
  if (cool) defines.COOL = ''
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
        // The trail is one line, so it has no bundle to soften.
        uStart: { value: role === 'trail' ? 1 : COOL_START },
      },
    ]),
    vertexShader: LINE_VERT,
    fragmentShader: LINE_FRAG,
    transparent: true,
    ...(cool
      ? {
          blending: THREE.CustomBlending,
          blendEquation: THREE.MaxEquation,
          blendSrc: THREE.OneFactor,
          blendDst: THREE.OneFactor,
        }
      : { blending: THREE.AdditiveBlending }),
    depthWrite: false,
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

// ─── The set ─────────────────────────────────────────────────────────────────

/**
 * One set of strands drawn in one call. Callers fill it with curves and
 * colours, and can show only the first part of each strand (an arrival growing
 * in) or fade it.
 */
export class StrandSet {
  /** What goes in the scene. */
  readonly object: THREE.Mesh<LineSegmentsGeometry, THREE.ShaderMaterial>
  private readonly opts: StrandSetOptions
  private count = 0

  constructor(opts: StrandSetOptions, specs: readonly StrandSpec[] = []) {
    this.opts = opts
    const mat = strandLineMaterial(opts.role, opts.cool ?? false)
    // Shared, so the strands move with the glass clock without a per-frame write.
    mat.uniforms.uTime = opts.time
    this.object = new THREE.Mesh(new LineSegmentsGeometry(), mat)
    this.object.frustumCulled = false
    this.setStrands(specs)
  }

  /** Replaces every strand. Cheap enough for a handful; the big sets rebuild only on data changes. */
  setStrands(specs: readonly StrandSpec[]) {
    const old = this.object.geometry
    const d = lineData(specs, this.opts.segments)
    this.count = d.count
    this.object.geometry = lineGeometry(d)
    old.dispose()
    this.object.visible = this.count > 0
  }

  /** The strands size themselves against the canvas, in CSS pixels. */
  setResolution(width: number, height: number) {
    this.object.material.uniforms.resolution!.value.set(width, height)
  }

  /** Shows each strand from its start up to `t` (0 to 1). */
  setReveal(t: number) {
    this.object.material.uniforms.uReveal!.value = t
  }

  setOpacity(o: number) {
    this.object.material.uniforms.opacity!.value = o
  }

  /** Ticket 498: a picked string is full from its first stop. A bundle starts soft. */
  setPicked(on: boolean) {
    this.object.material.uniforms.uStart!.value =
      on || this.opts.role === 'trail' ? 1 : COOL_START
  }

  setVisible(on: boolean) {
    this.object.visible = on && this.count > 0
  }

  dispose() {
    this.object.geometry.dispose()
    this.object.material.dispose()
  }
}
