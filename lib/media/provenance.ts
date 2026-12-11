import {
  AI_DIGITAL_SOURCE_TYPES,
  findGenerator,
  sourceTypeKind,
  type AiKind,
} from '@/lib/media/aiGenerators'

// =============================================================================
// Was this image made by AI? (ticket 300; spec from ticket 222)
// =============================================================================
// Reads the ORIGINAL file bytes, before anything re-encodes them. Both
// prepareImage (sharp) and the dashboard's canvas compression write a fresh
// file with no metadata, so a check after either sees nothing.
//
// Plain byte reading, no sharp, so the same function runs in the browser on
// the file the owner picked (before compression) and on the server on the file
// it received (site import, any caller that sends the original). The plan
// preferred sharp's metadata; sharp cannot run in the browser, and the browser
// is the only place a dashboard upload's metadata still exists.
//
// Signals, strongest first:
//   1. IPTC DigitalSourceType trainedAlgorithmicMedia or
//      compositeWithTrainedAlgorithmicMedia, anywhere in the file. C2PA
//      manifests (JPEG APP11, PNG caBX, WebP C2PA) and XMP both carry the term
//      as plain text, so a byte search finds it in either.
//   2. A known generator in XMP CreatorTool, tiff:Software or a history
//      softwareAgent.
//   3. A known generator in the EXIF Software tag (IFD0 0x0131).
//   4. PNG text chunks: a Software line, or the generation settings Stable
//      Diffusion tools write ("parameters" with Steps and Sampler; ComfyUI's
//      "prompt" or "workflow" graphs).
//
// No metadata means unknown, and unknown is allowed. This is a nudge, never
// proof: anyone can strip metadata, which is why photos can also be reported.
//
// Ticket 355: an AI result carries a `kind`. `generated` is made from scratch
// (trainedAlgorithmicMedia, or a from-scratch generator); `edited` is a real
// capture an AI tool changed (compositeWithTrainedAlgorithmicMedia, or a tool
// that also edits photos). The composite term is checked first, so a
// Photoshop Generative Fill file reads as edited.
// =============================================================================

export type ProvenanceSignal = 'digital_source_type' | 'xmp_tool' | 'exif_software' | 'png_text'

export type Provenance =
  | { aiMade: true; signal: ProvenanceSignal; detail: string; kind: AiKind }
  | { aiMade: false; signal: null; detail: null }

const UNKNOWN: Provenance = { aiMade: false, signal: null, detail: null }

/** What product_images.provenance stores (ticket 222). */
export type ProvenanceVerdict = 'clean' | 'ai_tagged' | 'unknown'

export interface ProvenanceRecord {
  verdict: ProvenanceVerdict
  kind: AiKind | null
  signal: ProvenanceSignal | null
  detail: string | null
  checked_at: string
}

/** Largest text chunk or XMP packet we decode. Real ones are a few KB. */
const MAX_TEXT = 256 * 1024

export function checkProvenance(bytes: Uint8Array): Provenance {
  for (const term of AI_DIGITAL_SOURCE_TYPES) {
    if (indexOfAscii(bytes, term) !== -1) {
      return { aiMade: true, signal: 'digital_source_type', detail: term, kind: sourceTypeKind(term) }
    }
  }

  const xmp = readXmp(bytes)
  if (xmp) {
    for (const tool of xmpTools(xmp)) {
      const g = findGenerator(tool)
      if (g) return { aiMade: true, signal: 'xmp_tool', detail: g.name, kind: g.kind }
    }
  }

  const container = readContainer(bytes)

  if (container.tiff) {
    const g = findGenerator(readIfd0Ascii(container.tiff, 0x0131))
    if (g) return { aiMade: true, signal: 'exif_software', detail: g.name, kind: g.kind }
  }

  for (const { keyword, text } of container.pngText) {
    const g = pngTextGenerator(keyword, text)
    if (g) return { aiMade: true, signal: 'png_text', detail: g.name, kind: g.kind }
  }

  return UNKNOWN
}

/**
 * The stored verdict (ticket 222). `clean`: no AI marker and the camera's own
 * EXIF Make or Model is there. `unknown`: no marker and no camera tags, the
 * normal case for a photo that was shared or saved again. `ai_tagged`: a marker.
 */
export function provenanceRecord(bytes: Uint8Array, now: Date = new Date()): ProvenanceRecord {
  const p = checkProvenance(bytes)
  const checked_at = now.toISOString()
  if (p.aiMade) return { verdict: 'ai_tagged', kind: p.kind, signal: p.signal, detail: p.detail, checked_at }
  const tiff = readContainer(bytes).tiff
  const camera = tiff ? readIfd0Ascii(tiff, 0x010f) || readIfd0Ascii(tiff, 0x0110) : null
  return { verdict: camera ? 'clean' : 'unknown', kind: null, signal: null, detail: null, checked_at }
}

// ─── Byte helpers ─────────────────────────────────────────────────────────────

export function indexOfAscii(bytes: Uint8Array, needle: string, from = 0): number {
  const n = needle.length
  if (n === 0) return from
  const first = needle.charCodeAt(0)
  let i = bytes.indexOf(first, from)
  while (i !== -1 && i + n <= bytes.length) {
    let k = 1
    while (k < n && bytes[i + k] === needle.charCodeAt(k)) k++
    if (k === n) return i
    i = bytes.indexOf(first, i + 1)
  }
  return -1
}

function latin1(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]!)
  return s
}

function utf8(bytes: Uint8Array): string {
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes)
}

function asciiAt(bytes: Uint8Array, at: number, s: string): boolean {
  if (at < 0 || at + s.length > bytes.length) return false
  for (let k = 0; k < s.length; k++) if (bytes[at + k] !== s.charCodeAt(k)) return false
  return true
}

// ─── XMP ──────────────────────────────────────────────────────────────────────

function readXmp(bytes: Uint8Array): string | null {
  const start = indexOfAscii(bytes, '<x:xmpmeta')
  if (start === -1) return null
  const endTag = '</x:xmpmeta>'
  const end = indexOfAscii(bytes, endTag, start)
  const stop = end === -1 ? Math.min(bytes.length, start + MAX_TEXT) : end + endTag.length
  return utf8(bytes.subarray(start, Math.min(stop, start + MAX_TEXT)))
}

const XMP_TOOL_FIELDS = '(?:xmp|xap):CreatorTool|tiff:Software|stEvt:softwareAgent'

/** Every CreatorTool, Software and softwareAgent value, attribute or element form. */
export function xmpTools(xmp: string): string[] {
  const out: string[] = []
  const attr = new RegExp(`(?:${XMP_TOOL_FIELDS})\\s*=\\s*(["'])([^"']*)\\1`, 'g')
  const elem = new RegExp(`<(${XMP_TOOL_FIELDS})>([^<]*)</\\1>`, 'g')
  for (const m of xmp.matchAll(attr)) out.push(m[2]!)
  for (const m of xmp.matchAll(elem)) out.push(m[2]!)
  return out
}

// ─── Containers: JPEG, PNG, WebP ──────────────────────────────────────────────

interface Container {
  /** The TIFF block inside the EXIF data, if any. */
  tiff: Uint8Array | null
  pngText: { keyword: string; text: string }[]
}

function readContainer(bytes: Uint8Array): Container {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return { tiff: jpegExif(bytes), pngText: [] }
  if (asciiAt(bytes, 1, 'PNG') && bytes[0] === 0x89) return readPng(bytes)
  if (asciiAt(bytes, 0, 'RIFF') && asciiAt(bytes, 8, 'WEBP')) return { tiff: webpExif(bytes), pngText: [] }
  return { tiff: null, pngText: [] }
}

function stripExifHeader(data: Uint8Array): Uint8Array {
  return asciiAt(data, 0, 'Exif\0\0') ? data.subarray(6) : data
}

function jpegExif(bytes: Uint8Array): Uint8Array | null {
  let i = 2
  while (i + 4 <= bytes.length) {
    if (bytes[i] !== 0xff) return null
    const marker = bytes[i + 1]!
    if (marker === 0xff) {
      i++
      continue
    }
    // Start of scan or end of image: the metadata segments are behind us.
    if (marker === 0xda || marker === 0xd9) return null
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      i += 2
      continue
    }
    const len = (bytes[i + 2]! << 8) | bytes[i + 3]!
    if (len < 2) return null
    const seg = bytes.subarray(i + 4, Math.min(bytes.length, i + 2 + len))
    if (marker === 0xe1 && asciiAt(seg, 0, 'Exif\0\0')) return seg.subarray(6)
    i += 2 + len
  }
  return null
}

function readPng(bytes: Uint8Array): Container {
  const out: Container = { tiff: null, pngText: [] }
  let i = 8
  while (i + 12 <= bytes.length) {
    const len = ((bytes[i]! << 24) >>> 0) + (bytes[i + 1]! << 16) + (bytes[i + 2]! << 8) + bytes[i + 3]!
    const type = latin1(bytes.subarray(i + 4, i + 8))
    const data = bytes.subarray(i + 8, Math.min(bytes.length, i + 8 + len))
    // Text chunks may sit before or after the image data, so read to the end.
    if (type === 'IEND') break
    if (type === 'eXIf') {
      out.tiff = stripExifHeader(data)
    } else if (type === 'tEXt' && len <= MAX_TEXT) {
      const nul = data.indexOf(0)
      if (nul > 0) out.pngText.push({ keyword: latin1(data.subarray(0, nul)), text: latin1(data.subarray(nul + 1)) })
    } else if (type === 'iTXt' && len <= MAX_TEXT) {
      const t = readItxt(data)
      if (t) out.pngText.push(t)
    }
    i += 12 + len
  }
  return out
}

/** iTXt: keyword\0 flag method lang\0 translated\0 text. Compressed text is skipped. */
function readItxt(data: Uint8Array): { keyword: string; text: string } | null {
  const k = data.indexOf(0)
  if (k <= 0 || k + 3 > data.length) return null
  if (data[k + 1] !== 0) return null
  const lang = data.indexOf(0, k + 3)
  if (lang === -1) return null
  const trans = data.indexOf(0, lang + 1)
  if (trans === -1) return null
  return { keyword: latin1(data.subarray(0, k)), text: utf8(data.subarray(trans + 1)) }
}

function webpExif(bytes: Uint8Array): Uint8Array | null {
  let i = 12
  while (i + 8 <= bytes.length) {
    const size = bytes[i + 4]! | (bytes[i + 5]! << 8) | (bytes[i + 6]! << 16) | ((bytes[i + 7]! << 24) >>> 0)
    if (asciiAt(bytes, i, 'EXIF')) return stripExifHeader(bytes.subarray(i + 8, Math.min(bytes.length, i + 8 + size)))
    i += 8 + size + (size % 2)
  }
  return null
}

// ─── EXIF (TIFF IFD0) ─────────────────────────────────────────────────────────

/** An ASCII tag from IFD0, or null. 0x0131 is Software. */
export function readIfd0Ascii(tiff: Uint8Array, tag: number): string | null {
  if (tiff.length < 8) return null
  const le = tiff[0] === 0x49 && tiff[1] === 0x49
  const be = tiff[0] === 0x4d && tiff[1] === 0x4d
  if (!le && !be) return null
  const u16 = (o: number) => (o + 2 > tiff.length ? -1 : le ? tiff[o]! | (tiff[o + 1]! << 8) : (tiff[o]! << 8) | tiff[o + 1]!)
  const u32 = (o: number) =>
    o + 4 > tiff.length
      ? -1
      : le
        ? (tiff[o]! | (tiff[o + 1]! << 8) | (tiff[o + 2]! << 16) | (tiff[o + 3]! << 24)) >>> 0
        : ((tiff[o]! << 24) | (tiff[o + 1]! << 16) | (tiff[o + 2]! << 8) | tiff[o + 3]!) >>> 0
  if (u16(2) !== 42) return null
  const ifd = u32(4)
  const count = u16(ifd)
  if (ifd < 8 || count <= 0) return null
  for (let e = 0; e < count && e < 512; e++) {
    const at = ifd + 2 + e * 12
    if (at + 12 > tiff.length) return null
    if (u16(at) !== tag) continue
    if (u16(at + 2) !== 2) return null
    const n = u32(at + 4)
    const start = n <= 4 ? at + 8 : u32(at + 8)
    if (n <= 0 || start < 0 || start + n > tiff.length) return null
    // EXIF says ASCII; real writers put UTF-8 there ("DALL·E").
    return utf8(tiff.subarray(start, start + n)).replace(/\0+$/, '').trim() || null
  }
  return null
}

// ─── PNG text ─────────────────────────────────────────────────────────────────

const STABLE_DIFFUSION = { name: 'Stable Diffusion', kind: 'generated' } as const

function pngTextGenerator(keyword: string, text: string): { name: string; kind: AiKind } | null {
  const key = keyword.toLowerCase()
  if (key === 'software' || key === 'creator tool') return findGenerator(text)
  // AUTOMATIC1111 and its forks write the whole generation setup here.
  if (key === 'parameters' && /\bSteps:\s*\d+/.test(text) && /\bSampler:/.test(text)) {
    return STABLE_DIFFUSION
  }
  // ComfyUI saves its node graph as JSON.
  if ((key === 'prompt' || key === 'workflow') && text.includes('"class_type"')) return STABLE_DIFFUSION
  if (key === 'workflow' && text.includes('"nodes"') && text.includes('"links"')) return STABLE_DIFFUSION
  return null
}
