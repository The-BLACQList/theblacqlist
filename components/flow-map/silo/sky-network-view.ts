/**
 * Ticket 319: draws the sky's gold node network (the maths is in
 * sky-network.ts). Three draws: the nodes and the pulse's light dots in one,
 * the lines in one, the ring in one. Buffers are made once and written in
 * place; nothing is built per frame.
 *
 * Every part adds light (so black adds nothing), ignores the fog (it's the far
 * sky, like the stars) and stays under the desktop bloom threshold, so it is
 * never fuzzy and never reads as haze. Clicks pass straight through it.
 */

import * as THREE from 'three'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js'

import {
  NETWORK_FLOW,
  NETWORK_GOLD,
  PULSE_FLOWS,
  angleDeg,
  candidatePairs,
  canvasToLinear,
  flareAt,
  flowAt,
  flowSpeed,
  linkStrength,
  nearestNodes,
  networkNodes,
  nodeDir,
  pickPulseNode,
  pulseAt,
  ringAt,
  type NetworkNode,
  type Vec3,
} from './sky-network'

/** Coming-soon's light dot: 1.8px radius. */
const FLOW_SIZE = 3.6
/** The ring's quad is a touch bigger than the ring, so its edge never clips. */
const RING_AT = 0.96

const DOT_VERT = /* glsl */ `
  uniform float uDpr;
  attribute float aSize;
  attribute vec3 aColor;
  varying vec3 vColor;
  varying float vEdge;
  void main() {
    vColor = aColor;
    // One more pixel than the dot, for a soft edge however small it is.
    float px = aSize + 1.0;
    vEdge = 1.0 / px;
    gl_PointSize = aSize > 0.0 ? px * uDpr : 0.0;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const DOT_FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vEdge;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = 1.0 - smoothstep(1.0 - 2.0 * vEdge, 1.0, d);
    if (a <= 0.0) discard;
    gl_FragColor = vec4(vColor, a);
    #include <colorspace_fragment>
  }
`

const RING_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const RING_FRAG = /* glsl */ `
  uniform vec3 uColor;
  varying vec2 vUv;
  void main() {
    float d = length(vUv - 0.5) * 2.0;
    // Pixels from the ring's middle: about a pixel and a half wide, as on coming-soon.
    float px = abs(d - ${RING_AT.toFixed(2)}) / max(fwidth(d), 1e-5);
    float a = 1.0 - smoothstep(0.25, 1.0, px);
    if (a <= 0.0) discard;
    gl_FragColor = vec4(uColor, a);
    #include <colorspace_fragment>
  }
`

const ADD = {
  transparent: true,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  fog: false,
} as const

function noRaycast() {}

export class SkyNetworkView {
  readonly object = new THREE.Group()
  private readonly seed: number
  private readonly nodes: NetworkNode[]
  private readonly pairs: Array<[number, number]>
  private readonly dirs: Vec3[]

  private readonly dots: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>
  private readonly dotPos: Float32Array
  private readonly dotCol: Float32Array
  private readonly dotSize: Float32Array

  private readonly lines: LineSegments2
  private readonly linePos: Float32Array
  private readonly lineCol: Float32Array

  private readonly ring: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>

  /** The pulse playing, its node and where its dots go. */
  private pulse = { index: -1, node: 0, targets: [] as number[], speeds: [] as number[] }
  private last = { time: NaN, motion: false }
  private readonly tmp = new THREE.Vector3()
  private readonly mix: [number, number, number] = [0, 0, 0]
  private readonly ringCol = new Float32Array(3)

  constructor(seed: number) {
    this.seed = seed
    this.nodes = networkNodes(seed)
    this.pairs = candidatePairs(this.nodes)
    this.dirs = this.nodes.map(() => ({ x: 0, y: 0, z: 0 }))

    const n = this.nodes.length + PULSE_FLOWS
    this.dotPos = new Float32Array(n * 3)
    this.dotCol = new Float32Array(n * 3)
    this.dotSize = new Float32Array(n)
    const dotGeo = new THREE.BufferGeometry()
    dotGeo.setAttribute('position', new THREE.BufferAttribute(this.dotPos, 3))
    dotGeo.setAttribute('aColor', new THREE.BufferAttribute(this.dotCol, 3))
    dotGeo.setAttribute('aSize', new THREE.BufferAttribute(this.dotSize, 1))
    this.dots = new THREE.Points(
      dotGeo,
      new THREE.ShaderMaterial({
        ...ADD,
        uniforms: { uDpr: { value: 1 } },
        vertexShader: DOT_VERT,
        fragmentShader: DOT_FRAG,
      })
    )

    this.linePos = new Float32Array(this.pairs.length * 6)
    this.lineCol = new Float32Array(this.pairs.length * 6)
    const lineGeo = new LineSegmentsGeometry()
    if (this.pairs.length > 0) {
      lineGeo.setPositions(this.linePos)
      lineGeo.setColors(this.lineCol)
    }
    this.lines = new LineSegments2(lineGeo, new LineMaterial({ ...ADD, vertexColors: true, linewidth: 1 }))
    this.lines.visible = this.pairs.length > 0

    this.ring = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.ShaderMaterial({
        ...ADD,
        uniforms: { uColor: { value: new THREE.Color(0, 0, 0) } },
        vertexShader: RING_VERT,
        fragmentShader: RING_FRAG,
        side: THREE.DoubleSide,
      })
    )
    this.ring.visible = false

    for (const o of [this.dots, this.lines, this.ring]) {
      o.frustumCulled = false
      o.raycast = noRaycast
      this.object.add(o)
    }
    this.object.raycast = noRaycast
    this.update(0, false, null)
  }

  /** Lines and dots are sized in CSS pixels against the canvas. */
  setResolution(width: number, height: number, dpr: number) {
    ;(this.lines.material as LineMaterial).resolution.set(width, height)
    this.dots.material.uniforms.uDpr!.value = dpr
  }

  /**
   * Moves everything to `time` (the glass clock, seconds). Pulses play only
   * while the motion is on; with it off the network is one still frame. Does
   * nothing when neither has changed, so a paused map costs nothing.
   */
  update(time: number, motion: boolean, camera: THREE.Camera | null) {
    if (time === this.last.time && motion === this.last.motion) return
    this.last.time = time
    this.last.motion = motion

    const { nodes, dirs } = this
    for (let i = 0; i < nodes.length; i++) {
      const d = nodeDir(nodes[i]!, time, dirs[i]!)
      const r = nodes[i]!.r
      this.dotPos.set([d.x * r, d.y * r, d.z * r], i * 3)
    }

    const pulse = motion ? pulseAt(this.seed, time) : null
    if (pulse && pulse.index !== this.pulse.index) this.startPulse(pulse.index, camera)
    const p = this.pulse

    // Nodes: the ring lights each one it passes, which then eases back down.
    for (let i = 0; i < nodes.length; i++) {
      const glow = pulse ? flareAt(pulse.age, angleDeg(dirs[i]!, dirs[p.node]!)) : 0
      for (let c = 0; c < 3; c++) this.mix[c] = NETWORK_GOLD[c]! + (NETWORK_FLOW[c]! - NETWORK_GOLD[c]!) * glow
      canvasToLinear(this.mix, Math.min(1, nodes[i]!.alpha + glow * 0.4), this.dotCol, i * 3)
      this.dotSize[i] = 2 * nodes[i]!.radius * (1 + glow * 0.5)
    }

    // The pulse's light dots, after the nodes in the same buffer.
    for (let f = 0; f < PULSE_FLOWS; f++) {
      const at = nodes.length + f
      const to = p.targets[f]
      const fl = pulse && to !== undefined ? flowAt(pulse.age, p.speeds[f]!) : null
      if (!fl || to === undefined) {
        this.dotSize[at] = 0
        this.dotCol.fill(0, at * 3, at * 3 + 3)
        continue
      }
      for (let c = 0; c < 3; c++) {
        const a = this.dotPos[p.node * 3 + c]!
        this.dotPos[at * 3 + c] = a + (this.dotPos[to * 3 + c]! - a) * fl.t
      }
      canvasToLinear(NETWORK_FLOW, fl.alpha, this.dotCol, at * 3)
      this.dotSize[at] = FLOW_SIZE
    }
    const g = this.dots.geometry
    g.getAttribute('position').needsUpdate = true
    g.getAttribute('aColor').needsUpdate = true
    g.getAttribute('aSize').needsUpdate = true

    // Lines: brighter as two nodes near, gone past the link distance.
    this.pairs.forEach(([i, j], k) => {
      this.linePos.set(this.dotPos.subarray(i * 3, i * 3 + 3), k * 6)
      this.linePos.set(this.dotPos.subarray(j * 3, j * 3 + 3), k * 6 + 3)
      canvasToLinear(NETWORK_GOLD, linkStrength(angleDeg(dirs[i]!, dirs[j]!)), this.lineCol, k * 6)
      this.lineCol.copyWithin(k * 6 + 3, k * 6, k * 6 + 3)
    })
    if (this.pairs.length > 0) {
      const lg = this.lines.geometry
      ;(lg.getAttribute('instanceStart') as THREE.InterleavedBufferAttribute).data.needsUpdate = true
      ;(lg.getAttribute('instanceColorStart') as THREE.InterleavedBufferAttribute).data.needsUpdate = true
    }

    // The ring, flat on the sky round the pulse's node.
    const ring = pulse ? ringAt(pulse.age) : null
    this.ring.visible = !!ring
    if (ring) {
      const node = nodes[p.node]!
      this.ring.position.fromArray(this.dotPos, p.node * 3)
      this.ring.lookAt(0, 0, 0)
      this.ring.scale.setScalar((2 * node.r * Math.tan((ring.deg * Math.PI) / 180)) / RING_AT)
      const col = this.ringCol
      canvasToLinear(NETWORK_GOLD, ring.alpha, col, 0)
      ;(this.ring.material.uniforms.uColor!.value as THREE.Color).setRGB(col[0]!, col[1]!, col[2]!)
    }
  }

  /** Picks the new pulse's node (one on screen when it can) and the nearest nodes its dots run to. */
  private startPulse(index: number, camera: THREE.Camera | null) {
    const onScreen: number[] = []
    if (camera) {
      for (let i = 0; i < this.nodes.length; i++) {
        const v = this.tmp.fromArray(this.dotPos, i * 3).project(camera)
        if (v.z < 1 && Math.abs(v.x) < 0.85 && Math.abs(v.y) < 0.85) onScreen.push(i)
      }
    }
    const node = pickPulseNode(this.seed, index, onScreen, this.nodes.length)
    this.pulse = {
      index,
      node,
      targets: nearestNodes(this.dirs, node, PULSE_FLOWS),
      speeds: Array.from({ length: PULSE_FLOWS }, (_, f) => flowSpeed(this.seed, index, f)),
    }
  }

  dispose() {
    this.dots.geometry.dispose()
    this.dots.material.dispose()
    this.lines.geometry.dispose()
    ;(this.lines.material as LineMaterial).dispose()
    this.ring.geometry.dispose()
    this.ring.material.dispose()
  }
}
