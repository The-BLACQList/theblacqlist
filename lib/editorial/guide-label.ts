/**
 * The small gold label above a guide's title (ticket 321).
 *
 * "City Guide" only when the guide is about a city. Every other guide,
 * including both launch guides, reads "Guide" (Marketing, 2026-12-05).
 * The page renders it in caps.
 */
export function guideLabel(city: string | null | undefined): string {
  return city?.trim() ? 'City Guide' : 'Guide'
}
