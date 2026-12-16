/**
 * Owners often type "glowsalon.com" or "www.glowsalon.com". Those get
 * "https://" in front. Anything with a scheme, or that doesn't look like a
 * web address, is left as typed, so each form's own check still decides
 * (the editor still refuses "http://").
 */
export function withWebsiteScheme<T extends string | null | undefined>(raw: T): T {
  if (!raw) return raw
  if (raw.includes('://')) return raw
  if (!/^[^\s/@:]+\.[^\s/@:]+(\/\S*)?$/.test(raw)) return raw
  return `https://${raw}` as T
}
