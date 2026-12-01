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

export interface AiGenerator {
  name: string
  pattern: RegExp
}

export const AI_GENERATORS: readonly AiGenerator[] = [
  { name: 'Midjourney', pattern: /\bmidjourney\b/i },
  { name: 'DALL-E', pattern: /\bdall[\s·._?-]?e\b/i },
  { name: 'Stable Diffusion', pattern: /\bstable[\s_-]?diffusion\b|\bsdxl\b|\bcomfyui\b|\bautomatic1111\b/i },
  { name: 'Adobe Firefly', pattern: /\bfirefly\b/i },
  { name: 'Google Imagen', pattern: /\bgoogle[\s_-]?imagen\b|\bimagen[\s_-]?\d/i },
  { name: 'Ideogram', pattern: /\bideogram\b/i },
  { name: 'Leonardo.Ai', pattern: /\bleonardo[\s.]?ai\b/i },
  { name: 'Flux', pattern: /\bflux[\s.-]?1\b|\bblack forest labs\b/i },
  { name: 'ChatGPT', pattern: /\bchatgpt\b|\bgpt-image\b|\bgpt-4o\b/i },
  { name: 'NovelAI', pattern: /\bnovelai\b/i },
  { name: 'Craiyon', pattern: /\bcraiyon\b/i },
  { name: 'Canva AI', pattern: /\bcanva[\s_-]?(?:ai|magic media|dream lab)\b/i },
]

/** The generator a tool string names, or null. */
export function matchGenerator(tool: string | null | undefined): string | null {
  if (!tool) return null
  for (const g of AI_GENERATORS) {
    if (g.pattern.test(tool)) return g.name
  }
  return null
}
