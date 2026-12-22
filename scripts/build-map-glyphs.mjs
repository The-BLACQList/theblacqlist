// =============================================================================
// Map label fonts (ticket 439)
// =============================================================================
// MapLibre reads its label fonts as signed-distance glyphs in PBF files, and
// the basemap host has no Inter or Jost. This draws them from the site's own
// font files (app/fonts, SIL Open Font License) into public/map-fonts. A
// character our fonts lack keeps its Noto Sans glyph (same license), so no
// letter in a place name ever goes missing. Ranges not built here still come
// from the basemap host (lib/map/mapFonts.ts).
//
//   node scripts/build-map-glyphs.mjs
//
// Run it again only when a font file or a range below changes.
// =============================================================================
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { chromium } from '@playwright/test'

const HOST = 'https://protomaps.github.io/basemaps-assets/fonts'
const RANGES = ['0-255', '8192-8447']
const FACES = [
  { out: 'inter-regular', file: 'inter-latin-wght.woff2', weight: 400, stand: 'Noto Sans Regular' },
  { out: 'inter-medium', file: 'inter-latin-wght.woff2', weight: 500, stand: 'Noto Sans Medium' },
  { out: 'jost-medium', file: 'jost-latin-wght.woff2', weight: 500, stand: 'Noto Sans Medium' },
]

// Both come with MapLibre, which draws its own local glyphs the same way.
const fromMapLibre = createRequire(createRequire(import.meta.url).resolve('maplibre-gl'))
const { default: Protobuf } = await import(fromMapLibre.resolve('pbf'))
const tinySdf = readFileSync(fromMapLibre.resolve('@mapbox/tiny-sdf'), 'utf8').replace('export default class', 'window.TinySDF = class')

function readGlyphs(bytes) {
  return new Protobuf(bytes).readFields((tag, glyphs, pbf) => {
    if (tag !== 1) return
    pbf.readMessage((t, list, p) => {
      if (t !== 3) return
      list.push(
        p.readMessage((g, glyph, q) => {
          if (g === 1) glyph.id = q.readVarint()
          else if (g === 2) glyph.bitmap = q.readBytes()
          else if (g === 3) glyph.width = q.readVarint()
          else if (g === 4) glyph.height = q.readVarint()
          else if (g === 5) glyph.left = q.readSVarint()
          else if (g === 6) glyph.top = q.readSVarint()
          else if (g === 7) glyph.advance = q.readVarint()
        }, {})
      )
    }, glyphs)
  }, [])
}

function writeGlyphs(name, range, glyphs) {
  const pbf = new Protobuf()
  pbf.writeMessage(1, (_, p) => {
    p.writeStringField(1, name)
    p.writeStringField(2, range)
    for (const glyph of glyphs) {
      p.writeMessage(3, (g, q) => {
        q.writeVarintField(1, g.id)
        if (g.bitmap?.length) q.writeBytesField(2, g.bitmap)
        q.writeVarintField(3, g.width ?? 0)
        q.writeVarintField(4, g.height ?? 0)
        q.writeSVarintField(5, g.left ?? 0)
        q.writeSVarintField(6, g.top ?? 0)
        q.writeVarintField(7, g.advance ?? 0)
      }, glyph)
    }
  }, null)
  return pbf.finish()
}

const browser = await chromium.launch()
const page = await browser.newPage()
await page.addScriptTag({ content: tinySdf })

for (const face of FACES) {
  const font = readFileSync(new URL(`../app/fonts/${face.file}`, import.meta.url)).toString('base64')
  await page.evaluate(
    async ([name, data]) => {
      const loaded = new FontFace(name, `url(data:font/woff2;base64,${data})`, { weight: '100 900' })
      document.fonts.add(await loaded.load())
    },
    [face.out, font]
  )
  for (const range of RANGES) {
    const answer = await fetch(`${HOST}/${encodeURIComponent(face.stand)}/${range}.pbf`)
    if (!answer.ok) throw new Error(`${face.stand} ${range}: ${answer.status}`)
    const glyphs = readGlyphs(new Uint8Array(await answer.arrayBuffer()))
    const drawn = await page.evaluate(
      ([name, weight, ids]) => {
        const pen = (fallback) =>
          new window.TinySDF({ fontSize: 24, buffer: 3, radius: 8, cutoff: 0.25, fontFamily: `'${name}', ${fallback}`, fontWeight: String(weight) })
        const [a, b] = [pen('serif'), pen('monospace')]
        return ids.map((id) => {
          const char = String.fromCodePoint(id)
          const [g, other] = [a.draw(char), b.draw(char)]
          // Two fallbacks that disagree mean the font itself has no such letter.
          const ours = g.glyphAdvance === other.glyphAdvance && g.data.length === other.data.length && g.data.every((v, i) => v === other.data[i])
          return ours ? { id, bitmap: [...g.data], width: g.glyphWidth, height: g.glyphHeight, left: g.glyphLeft, top: g.glyphTop, advance: g.glyphAdvance } : null
        })
      },
      [face.out, face.weight, glyphs.map((g) => g.id)]
    )
    // Server glyphs count `top` down from a line above the letter. The offset is
    // read off Noto's own capital H, so both fonts sit on one baseline.
    const capital = Math.round(24 * 0.714)
    const lift = readGlyphs.lift ?? (readGlyphs.lift = glyphs.find((g) => g.id === 72).top - capital)
    let ours = 0
    const merged = glyphs.map((stand, i) => {
      const g = drawn[i]
      if (!g) return stand
      ours++
      const blank = g.width === 0 || g.height === 0
      return {
        id: g.id,
        bitmap: blank ? undefined : Uint8Array.from(g.bitmap),
        width: blank ? 0 : g.width,
        height: blank ? 0 : g.height,
        left: Math.round(g.left),
        top: blank ? 0 : Math.round(g.top) + lift,
        advance: Math.round(g.advance),
      }
    })
    const dir = new URL(`../public/map-fonts/${face.out}/`, import.meta.url)
    mkdirSync(dir, { recursive: true })
    const bytes = writeGlyphs(face.out, range, merged)
    writeFileSync(new URL(`${range}.pbf`, dir), bytes)
    console.log(`${face.out} ${range}: ${ours} of ${merged.length} ours, ${Math.round(bytes.length / 1024)} KB`)
  }
}
await browser.close()
