// =============================================================================
// Ticket 402: what the site sells, for its category
// =============================================================================
// A shop's products say what it is better than its home page does. A Shopify
// store serves its public product list at /products.json; we keep each
// product's name and type and nothing else (no prices, no descriptions, no
// photos). Other sites' shop pages are read as text by morePages.ts. Pure: the
// fetch (robots, time budget) is in siteImportCore.ts.
// =============================================================================

export const MAX_PRODUCT_NAMES = 30
export const PRODUCT_NAME_MAX = 80
/** Shopify's public list, first page, at most MAX_PRODUCT_NAMES products. */
export const SHOPIFY_PRODUCTS_PATH = `/products.json?limit=${MAX_PRODUCT_NAMES}`
/** 30 products with their descriptions run ~150 KB; this leaves room. */
export const PRODUCTS_MAX_BYTES = 1024 * 1024

export interface FoundProduct {
  name: string
  /** The store's own label, e.g. "Body Oil". Null when it set none. */
  type: string | null
}

/** True when the page is served by a Shopify store. */
export function looksLikeShopify(html: string): boolean {
  return (
    /<meta[^>]+name=["']generator["'][^>]+content=["']Shopify/i.test(html) ||
    /\bShopify\.shop\s*=/.test(html) ||
    /\/\/cdn\.shopify\.com\//i.test(html)
  )
}

function clean(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const text = value
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!text) return null
  return text.length > PRODUCT_NAME_MAX ? text.slice(0, PRODUCT_NAME_MAX).trim() : text
}

/** Names and types from a /products.json body. Empty for anything else. */
export function parseProductsJson(body: string): FoundProduct[] {
  let json: unknown
  try {
    json = JSON.parse(body)
  } catch {
    return []
  }
  const list = (json as { products?: unknown } | null)?.products
  if (!Array.isArray(list)) return []
  const out: FoundProduct[] = []
  const seen = new Set<string>()
  for (const item of list) {
    if (out.length >= MAX_PRODUCT_NAMES) break
    if (!item || typeof item !== 'object') continue
    const p = item as Record<string, unknown>
    const name = clean(p.title)
    if (!name || seen.has(name.toLowerCase())) continue
    seen.add(name.toLowerCase())
    out.push({ name, type: clean(p.product_type) })
  }
  return out
}
