import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { strandSeed, type StrandSpec } from '@/components/flow-map/silo/strand-geometry'
import { StrandSet, type StrandRole } from '@/components/flow-map/silo/strands'

// Ticket 494: cooler light. Lines that cross show the brightest one instead of
// the sum, so a bundle keeps its family's colour. Off, nothing changes.

const spec = (id: string): StrandSpec => ({
  curve: new THREE.CubicBezierCurve3(
    new THREE.Vector3(0, 10, 0),
    new THREE.Vector3(4, 8, 1),
    new THREE.Vector3(8, 3, -2),
    new THREE.Vector3(10, 0, 0)
  ),
  from: new THREE.Color(1, 0.5, 0),
  to: new THREE.Color(0, 0.5, 1),
  seed: strandSeed(id),
})

const material = (role: StrandRole, cool?: boolean) =>
  new StrandSet({ role, segments: 8, time: { value: 0 }, cool }, [spec('a')]).object.material

const COOLED: StrandRole[] = ['link', 'supply', 'trail', 'draw']

describe('cooler strands', () => {
  it.each(COOLED)('%s lines keep the brighter colour where they cross', (role) => {
    const m = material(role, true)
    expect(m.blending).toBe(THREE.CustomBlending)
    expect(m.blendEquation).toBe(THREE.MaxEquation)
    expect(m.defines).toHaveProperty('COOL')
  })

  it.each([...COOLED, 'pending'] as StrandRole[])('%s lines are unchanged with it off', (role) => {
    const m = material(role)
    expect(m.blending).toBe(THREE.AdditiveBlending)
    expect(m.defines).not.toHaveProperty('COOL')
  })

  it("never changes the reader's own pending line", () => {
    const m = material('pending', true)
    expect(m.blending).toBe(THREE.AdditiveBlending)
    expect(m.defines).not.toHaveProperty('COOL')
  })

  it('softens the start of a bundle, but not the single trail', () => {
    expect(material('link', true).uniforms.uStart!.value).toBeLessThan(0.5)
    expect(material('trail', true).uniforms.uStart!.value).toBe(1)
  })

  it('keeps every line the same width and speed (ticket 250)', () => {
    for (const role of COOLED) {
      expect(material(role, true).uniforms.linewidth!.value).toBe(
        material(role).uniforms.linewidth!.value
      )
    }
  })

  it('never uses pow in the strand shaders (ticket 267: black patches on iPhone)', () => {
    expect(material('link', true).fragmentShader).not.toMatch(/\bpow\s*\(/)
  })
})

describe('the flag', () => {
  it('is read once, on the page, and handed down', () => {
    const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
    expect(read('app/(public)/flow-map/page.tsx')).toContain(
      "tighten={isFeatureEnabled('collectiveTighten')}"
    )
    expect(read('components/flow-map/silo/SiloExperience.tsx')).toContain('tighten = false')
  })
})
