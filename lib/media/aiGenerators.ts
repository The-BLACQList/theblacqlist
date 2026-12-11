// =============================================================================
// AI image generators we recognise by name (ticket 300; spec from ticket 222)
// =============================================================================
// Matched only against tool fields: XMP CreatorTool, XMP/EXIF/PNG Software.
// Never against captions or descriptions, where "a Firefly Lane bakery" is a
// real business. Word boundaries keep "imagen" (Spanish for image) and similar
// from matching on their own.
//
// The list is a hint, not a guarantee. Stripping metadata defeats it in one
// step, which is why a photo with no metadata counts as unknown and is allowed,
// and why customers can still report a photo.
// =============================================================================

/** IPTC DigitalSourceType terms that mean the image was made by a generative model. */
export const AI_DIGITAL_SOURCE_TYPES = [
  'compositeWithTrainedAlgorithmicMedia',
  'trainedAlgorithmicMedia',
] as const

/**
 * Ticket 355: `generated` tools only make images from scratch; `edited` tools
 * also edit real photos (Generative Fill and the like), so a file they touched
 * may still show the real item.
 */
export type AiKind = 'generated' | 'edited'

export interface AiGenerator {
  name: string
  pattern: RegExp
  kind: AiKind
}

export const AI_GENERATORS: readonly AiGenerator[] = [
  { name: 'Midjourney', pattern: /\bmidjourney\b/i, kind: 'generated' },
  { name: 'DALL-E', pattern: /\bdall[\s·._?-]?e\b/i, kind: 'generated' },
  { name: 'Stable Diffusion', pattern: /\bstable[\s_-]?diffusion\b|\bsdxl\b|\bcomfyui\b|\bautomatic1111\b/i, kind: 'generated' },
  { name: 'Adobe Firefly', pattern: /\bfirefly\b/i, kind: 'edited' },
  { name: 'Google Imagen', pattern: /\bgoogle[\s_-]?imagen\b|\bimagen[\s_-]?\d/i, kind: 'generated' },
  { name: 'Ideogram', pattern: /\bideogram\b/i, kind: 'generated' },
  { name: 'Leonardo.Ai', pattern: /\bleonardo[\s.]?ai\b/i, kind: 'generated' },
  { name: 'Flux', pattern: /\bflux[\s.-]?1\b|\bblack forest labs\b/i, kind: 'generated' },
  { name: 'ChatGPT', pattern: /\bchatgpt\b|\bgpt-image\b|\bgpt-4o\b/i, kind: 'edited' },
  { name: 'NovelAI', pattern: /\bnovelai\b/i, kind: 'generated' },
  { name: 'Craiyon', pattern: /\bcraiyon\b/i, kind: 'generated' },
  { name: 'Canva AI', pattern: /\bcanva[\s_-]?(?:ai|magic media|dream lab)\b/i, kind: 'edited' },
]

/** The generator a tool string names, or null. */
export function matchGenerator(tool: string | null | undefined): string | null {
  return findGenerator(tool)?.name ?? null
}

/** The generator entry a tool string names, or null. */
export function findGenerator(tool: string | null | undefined): AiGenerator | null {
  if (!tool) return null
  for (const g of AI_GENERATORS) {
    if (g.pattern.test(tool)) return g
  }
  return null
}

/** The kind a DigitalSourceType term means. The composite term is an edit of a real capture. */
export function sourceTypeKind(term: (typeof AI_DIGITAL_SOURCE_TYPES)[number]): AiKind {
  return term === 'compositeWithTrainedAlgorithmicMedia' ? 'edited' : 'generated'
}
