// =============================================================================
// Shopify adapter (ticket 360, Shop round 2 2f)
// =============================================================================
// Pure, so it runs in the browser for a CSV (no upload size limit to fight)
// and on the server for a store link, and is unit-tested with saved files in
// tests/fixtures/shopify/.
//
//   * parseProductsJson: the public `/products.json` catalog of a store.
//   * parseShopifyCsv:   the file from Products → Export in the Shopify admin.
//   * normaliseStoreUrl, redirectAllowed, sameStore: the link guard.
//   * importedProductSchema: what the server accepts back from the browser.
//
// Both parsers end in `finish`, which cuts a product to our editor's limits
// and notes what needs a look.
// =============================================================================

import { z } from 'zod'

import { DEPARTMENT_TYPES, PRODUCT_DEPARTMENTS, type ProductDepartment } from '@/lib/marketplace/departments'
import { isClosedToSellers } from '@/lib/marketplace/prohibited'
import { departmentFor } from './guessDepartment'
import type { ImportedImage, ImportedOption, ImportedProduct, ImportedVariant, LookReason } from './types'

export const IMPORT_MAX_PRODUCTS = 250
export const STORE_PAGE_SIZE = 250
export const STORE_PAGES_MAX = 20
export const CSV_MAX_BYTES = 5 * 1024 * 1024
/** Styled images per product (PRODUCT_STYLED_MAX). Physical imports land there. */
export const IMPORT_PHOTOS_PHYSICAL = 6
/** Photos per product (PRODUCT_PHOTOS_MAX). A download has no Styled limit. */
export const IMPORT_PHOTOS_DIGITAL = 8

const NAME_MAX = 200
const DESCRIPTION_MAX = 5000
const OPTION_TEXT_MAX = 30
const OPTION_VALUES_MAX = 20
const VARIANTS_MAX = 100
const SKU_MAX = 64
const TAGS_MAX = 10
const TAG_MAX = 30
const ALT_MAX = 200
const CATEGORY_MAX = 300
const QUANTITY_MAX = 100_000
const PRICE_MAX_CENTS = 100_000_00

export const COULD_NOT_READ = "We Couldn't Read That Store. Upload Your Shopify CSV Instead."
export const LINK_MISMATCH = "Store link doesn't match your page"

// ---------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '-',
  mdash: '-',
  hellip: '...',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
  bull: '•',
  copy: '©',
  trade: '™',
}

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] === '#') {
      const n = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10)
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ''
    }
    return ENTITIES[code.toLowerCase()] ?? whole
  })
}

/**
 * Shopify's HTML description → plain text. Paragraphs and line breaks are
 * kept, list items become "• " lines, scripts and styles are dropped whole.
 */
export function cleanHtml(html: string | null | undefined): string {
  if (!html) return ''
  const text = html
    .replace(/<(script|style|iframe|noscript)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<li\b[^>]*>/gi, '\n• ')
    .replace(/<\/li\s*>/gi, '')
    .replace(/<\/(tr|p|div|h[1-6]|ul|ol|table|blockquote|section|article)\s*>/gi, '\n\n')
    .replace(/<[^>]*>/g, '')
  return decodeEntities(text)
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t\f\v ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, DESCRIPTION_MAX)
}

const clip = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max).trim() : '')
const clipOrNull = (v: unknown, max: number): string | null => clip(v, max) || null

/** "12.50", 12.5 → 1250. Null for 0, negatives and anything that isn't a price. */
export function priceToCents(value: unknown): number | null {
  const raw = typeof value === 'number' ? String(value) : typeof value === 'string' ? value.replace(/[$,\s]/g, '') : ''
  if (!/^\d+(\.\d+)?$/.test(raw)) return null
  const cents = Math.round(parseFloat(raw) * 100)
  return cents > 0 && cents <= PRICE_MAX_CENTS ? cents : null
}

function toQuantity(value: unknown): number | null {
  const raw = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value.trim()) : NaN
  if (!Number.isFinite(raw)) return null
  return Math.min(QUANTITY_MAX, Math.max(0, Math.floor(raw)))
}

function toTags(value: unknown): string[] {
  const list = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : []
  const tags = list.map((t) => clip(t, TAG_MAX)).filter(Boolean)
  return [...new Set(tags)].slice(0, TAGS_MAX)
}

/** A Shopify type that is exactly one of ours, in a department sellers can use. */
export function matchProductType(type: string | null | undefined): { department: ProductDepartment; productType: string } | null {
  const wanted = (type ?? '').trim().toLowerCase()
  if (!wanted) return null
  for (const department of PRODUCT_DEPARTMENTS) {
    if (isClosedToSellers(department)) continue
    const hit = DEPARTMENT_TYPES[department].find((t) => t.toLowerCase() === wanted)
    if (hit) return { department, productType: hit }
  }
  return null
}

// ---------------------------------------------------------------------------
// Images
// ---------------------------------------------------------------------------

/** Images are fetched from Shopify's CDN and nowhere else. */
export function isShopifyCdn(src: string): boolean {
  try {
    const url = new URL(src)
    return url.protocol === 'https:' && url.hostname === 'cdn.shopify.com' && !url.port && !url.username
  } catch {
    return false
  }
}

type RawImage = { src: unknown; alt: unknown; position: number; /** Indexes into RawProduct.variants. */ variants: number[] }

/**
 * CDN photos in the store's order, each once. A photo listed twice (the CSV
 * names a variant's photo again on its row) keeps every variant it is for.
 */
function cleanImages(list: RawImage[], variantIdAt: (i: number) => string | null): ImportedImage[] {
  const bySrc = new Map<string, ImportedImage>()
  for (const img of [...list].sort((a, b) => a.position - b.position)) {
    const src = typeof img.src === 'string' ? img.src.trim().replace(/^\/\//, 'https://') : ''
    if (!isShopifyCdn(src)) continue
    const ids = img.variants.map(variantIdAt).filter((id): id is string => id !== null)
    const known = bySrc.get(src)
    if (known) {
      known.variantIds = [...new Set([...known.variantIds, ...ids])]
      if (!known.alt) known.alt = clipOrNull(img.alt, ALT_MAX)
      continue
    }
    bySrc.set(src, { src, alt: clipOrNull(img.alt, ALT_MAX), variantIds: [...new Set(ids)] })
  }
  return [...bySrc.values()]
}

// ---------------------------------------------------------------------------
// Shared finishing step
// ---------------------------------------------------------------------------

type RawVariant = {
  externalId: string | null
  values: Array<string | null>
  price: unknown
  compareAt: unknown
  sku: unknown
  requiresShipping: boolean
  quantity: unknown
}

type RawProduct = {
  handle: string
  title: string
  bodyHtml: string
  productType: string
  category: string
  tags: unknown
  optionNames: string[]
  variants: RawVariant[]
  images: RawImage[]
  sourceUrl: string | null
  hiddenInStore: boolean
}

const DEFAULT_TITLE = 'default title'

function finish(raw: RawProduct): ImportedProduct | null {
  const handle = clip(raw.handle, 255)
  if (!handle) return null
  const look = new Set<LookReason>()

  // Shopify's one-size product carries a "Title / Default Title" option.
  const names = raw.optionNames.map((n) => clip(n, OPTION_TEXT_MAX))
  const single =
    raw.variants.length <= 1 &&
    raw.variants.every((v) => (v.values[0] ?? '').trim().toLowerCase() === DEFAULT_TITLE || !v.values[0])
  const optionCount = single ? 0 : Math.max(names.filter(Boolean).length, ...raw.variants.map((v) => v.values.filter(Boolean).length))
  if (optionCount > 2) look.add('third_option')
  const kept = Math.min(optionCount, 2)

  const options: ImportedOption[] = []
  for (let i = 0; i < kept; i++) options.push({ name: names[i] || `Option ${i + 1}`, values: [] })

  const variants: ImportedVariant[] = []
  const keys = new Map<string, string>()
  // Which kept variant each store variant became, for its photos.
  const keptAs: Array<string | null> = raw.variants.map(() => null)
  for (const [rawIndex, v] of raw.variants.entries()) {
    if (variants.length >= VARIANTS_MAX) break
    const values = options.map((_, i) => clip(v.values[i], OPTION_TEXT_MAX) || null)
    if (values.some((x) => x === null)) continue
    // Values past our 20-choice limit drop their variants.
    let fits = true
    values.forEach((value, i) => {
      const list = options[i]!.values
      if (!list.includes(value!)) {
        if (list.length >= OPTION_VALUES_MAX) fits = false
        else list.push(value!)
      }
    })
    if (!fits) {
      look.add('third_option')
      continue
    }
    // Dropping a third option can make two variants the same choice.
    const key = values.join('\u0000')
    const same = keys.get(key)
    if (same !== undefined) {
      keptAs[rawIndex] = same
      continue
    }
    const externalId = clip(v.externalId, 64) || key.replace(/\u0000/g, '/') || 'default'
    keys.set(key, externalId)
    keptAs[rawIndex] = externalId

    const priceCents = priceToCents(v.price)
    const compare = priceToCents(v.compareAt)
    variants.push({
      externalId,
      option1: values[0] ?? null,
      option2: values[1] ?? null,
      priceCents,
      compareAtCents: compare && priceCents && compare > priceCents ? compare : null,
      sku: clipOrNull(v.sku, SKU_MAX),
      requiresShipping: v.requiresShipping,
      quantity: toQuantity(v.quantity),
    })
  }
  // Options whose choices fell away with their variants.
  options.forEach((o, i) => {
    o.values = o.values.filter((val) => variants.some((v) => (i === 0 ? v.option1 : v.option2) === val))
  })

  if (variants.length === 0) {
    keptAs.fill(null)
    variants.push({
      externalId: 'default',
      option1: null,
      option2: null,
      priceCents: null,
      compareAtCents: null,
      sku: null,
      requiresShipping: true,
      quantity: null,
    })
    options.length = 0
  }
  if (variants.some((v) => v.priceCents === null)) look.add('no_price')

  const kind: ImportedProduct['kind'] = raw.variants.length > 0 && raw.variants.every((v) => !v.requiresShipping) ? 'digital' : 'physical'
  // A one-size product has no variant to show a photo for.
  const linkable = options.length > 0
  const images = cleanImages(raw.images, (i) => (linkable ? (keptAs[i] ?? null) : null)).slice(0, kind === 'digital' ? IMPORT_PHOTOS_DIGITAL : IMPORT_PHOTOS_PHYSICAL)
  if (images.length === 0) look.add('no_photo')

  const title = clip(raw.title, NAME_MAX)
  return {
    externalId: handle,
    handle,
    name: title.length >= 2 ? title : clip(handle.replace(/-/g, ' '), NAME_MAX),
    description: cleanHtml(raw.bodyHtml),
    productType: clipOrNull(raw.productType, 100),
    category: clipOrNull(raw.category, CATEGORY_MAX),
    tags: toTags(raw.tags),
    options,
    variants,
    images,
    kind,
    sourceUrl: raw.sourceUrl,
    hiddenInStore: raw.hiddenInStore,
    look: [...look],
    aiGuess: null,
  }
}

// ---------------------------------------------------------------------------
// products.json
// ---------------------------------------------------------------------------

type JsonRecord = Record<string, unknown>
const isRecord = (v: unknown): v is JsonRecord => typeof v === 'object' && v !== null && !Array.isArray(v)
const asString = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '')

/**
 * One page of `https://{store}/products.json`. Null when the body isn't a
 * Shopify catalog (a password page, another platform, an error).
 */
export function parseProductsJson(body: unknown, storeOrigin: string | null): ImportedProduct[] | null {
  if (!isRecord(body) || !Array.isArray(body.products)) return null
  const out: ImportedProduct[] = []
  for (const p of body.products) {
    if (!isRecord(p)) continue
    const handle = asString(p.handle)
    const options = Array.isArray(p.options) ? p.options.filter(isRecord) : []
    const variants = (Array.isArray(p.variants) ? p.variants : []).filter(isRecord)
    const images = (Array.isArray(p.images) ? p.images : []).filter(isRecord)
    const variantIndex = new Map(variants.map((v, i) => [asString(v.id), i] as const))
    const product = finish({
      handle,
      title: asString(p.title),
      bodyHtml: asString(p.body_html),
      productType: asString(p.product_type),
      category: '',
      tags: p.tags,
      optionNames: options.map((o) => asString(o.name)),
      variants: variants.map((v) => ({
        externalId: asString(v.id) || null,
        values: [v.option1, v.option2, v.option3].map((x) => (typeof x === 'string' ? x : null)),
        price: v.price,
        compareAt: v.compare_at_price,
        sku: v.sku,
        requiresShipping: v.requires_shipping !== false,
        quantity: null,
      })),
      images: images.map((img, i) => ({
        src: img.src,
        alt: img.alt,
        position: typeof img.position === 'number' ? img.position : i + 1,
        variants: (Array.isArray(img.variant_ids) ? img.variant_ids : [])
          .map((id) => variantIndex.get(asString(id)))
          .filter((x): x is number => x !== undefined),
      })),
      sourceUrl: storeOrigin && handle ? `${storeOrigin}/products/${encodeURIComponent(handle)}` : null,
      hiddenInStore: false,
    })
    if (product) out.push(product)
  }
  return out
}

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

/** RFC 4180 rows: quoted fields may hold commas, quotes ("") and line breaks. */
export function csvRows(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  const s = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!
    if (quoted) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          field += '"'
          i++
        } else quoted = false
      } else field += c
    } else if (c === '"') quoted = true
    else if (c === ',') {
      row.push(field)
      field = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else field += c
  }
  if (field !== '' || row.length) {
    row.push(field)
    rows.push(row)
  }
  return rows.filter((r) => r.some((f) => f.trim() !== ''))
}

export type CsvResult = { products: ImportedProduct[] } | { error: string }

export const CSV_NOT_SHOPIFY =
  "That file doesn't look like a Shopify product export. In Shopify, go to Products, then Export, and choose CSV for Excel or Numbers."

/** The Shopify product export, rows grouped by Handle. */
export function parseShopifyCsv(text: string): CsvResult {
  const rows = csvRows(text)
  const header = (rows[0] ?? []).map((h) => h.trim().toLowerCase())
  const col = (name: string) => header.indexOf(name.toLowerCase())
  const iHandle = col('Handle')
  if (iHandle < 0 || col('Title') < 0 || (col('Variant Price') < 0 && col('Image Src') < 0)) return { error: CSV_NOT_SHOPIFY }

  const at = (r: string[], name: string) => {
    const i = col(name)
    return i >= 0 ? (r[i] ?? '').trim() : ''
  }
  const groups = new Map<string, string[][]>()
  for (const r of rows.slice(1)) {
    const handle = (r[iHandle] ?? '').trim()
    if (!handle) continue
    const list = groups.get(handle)
    if (list) list.push(r)
    else groups.set(handle, [r])
  }

  const products: ImportedProduct[] = []
  for (const [handle, group] of groups) {
    const first = group.find((r) => at(r, 'Title')) ?? group[0]!
    const optionNames = [at(first, 'Option1 Name'), at(first, 'Option2 Name'), at(first, 'Option3 Name')].filter(Boolean)
    const variantRows = group.filter(
      (r) => at(r, 'Option1 Value') || at(r, 'Variant Price') || at(r, 'Variant SKU')
    )
    const images: RawImage[] = []
    group.forEach((r, i) => {
      const src = at(r, 'Image Src')
      if (src) images.push({ src, alt: at(r, 'Image Alt Text'), position: Number(at(r, 'Image Position')) || 1000 + i, variants: [] })
      // A variant's photo: usually one of the product's photos again, so it
      // becomes a link to that variant. A photo listed only here is kept too.
      const variantImage = at(r, 'Variant Image')
      const v = variantRows.indexOf(r)
      if (variantImage) images.push({ src: variantImage, alt: '', position: 2000 + i, variants: v >= 0 ? [v] : [] })
    })
    const status = at(first, 'Status').toLowerCase()
    const product = finish({
      handle,
      title: at(first, 'Title'),
      bodyHtml: at(first, 'Body (HTML)'),
      productType: at(first, 'Type'),
      category: at(first, 'Product Category'),
      tags: at(first, 'Tags'),
      optionNames,
      variants: variantRows.map((r) => ({
        externalId: null,
        values: [at(r, 'Option1 Value') || null, at(r, 'Option2 Value') || null, at(r, 'Option3 Value') || null],
        price: at(r, 'Variant Price'),
        compareAt: at(r, 'Variant Compare At Price'),
        sku: at(r, 'Variant SKU'),
        requiresShipping: at(r, 'Variant Requires Shipping').toLowerCase() !== 'false',
        quantity: at(r, 'Variant Inventory Qty'),
      })),
      images,
      sourceUrl: null,
      hiddenInStore: status === 'draft' || status === 'archived',
    })
    if (product) products.push(product)
  }
  return { products }
}

// ---------------------------------------------------------------------------
// Store link guard
// ---------------------------------------------------------------------------

/** "www.Shop.com" → "shop.com". */
export function bareHost(host: string): string {
  return host.trim().toLowerCase().replace(/\.$/, '').replace(/^www\./, '')
}

export const isMyShopify = (host: string) => bareHost(host).endsWith('.myshopify.com')

export type StoreUrl = { ok: true; origin: string; host: string } | { ok: false; error: string }

/**
 * What the owner pasted → the store's https origin. A missing scheme or
 * http is read as https. Paths are dropped: the catalog lives at the root.
 */
export function normaliseStoreUrl(input: string): StoreUrl {
  const bad = { ok: false as const, error: 'Paste your store address, such as yourstore.com.' }
  const raw = input.trim()
  if (!raw || raw.length > 300) return bad
  let url: URL
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`)
  } catch {
    return bad
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return bad
  if (url.username || url.password || url.port) return bad
  const host = url.hostname.toLowerCase().replace(/\.$/, '')
  // A name with a dot, never an IP address or a local name.
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) || /^[\d.]+$/.test(host) || /^(localhost|.*\.local|.*\.internal)$/.test(host)) {
    return bad
  }
  return { ok: true, origin: `https://${host}`, host }
}

export function productsJsonUrl(origin: string, page: number): string {
  return `${origin}/products.json?limit=${STORE_PAGE_SIZE}&page=${page}`
}

/**
 * A store may send us to its own www or bare name, to its myshopify.com
 * name, or from that name on to its own domain. Nowhere else.
 */
export function redirectAllowed(from: string, to: string, startHost: string): boolean {
  const a = bareHost(from)
  const b = bareHost(to)
  if (a === b) return true
  if (isMyShopify(b)) return true
  return isMyShopify(a) || isMyShopify(startHost)
}

/** The store and the owner's page website are the same place. */
export function sameStore(storeHosts: readonly string[], websiteUrl: string | null | undefined): boolean {
  if (!websiteUrl) return false
  let site: string
  try {
    site = bareHost(new URL(/^https?:\/\//i.test(websiteUrl) ? websiteUrl : `https://${websiteUrl}`).hostname)
  } catch {
    return false
  }
  return storeHosts.some((h) => bareHost(h) === site)
}

// ---------------------------------------------------------------------------
// What the server takes back from the browser
// ---------------------------------------------------------------------------

const text = (max: number) => z.string().max(max)
const cents = z.number().int().positive().max(PRICE_MAX_CENTS).nullable()

export const importedProductSchema = z
  .object({
    externalId: text(255).min(1),
    handle: text(255).min(1),
    name: text(NAME_MAX).min(2),
    description: text(DESCRIPTION_MAX),
    productType: text(100).nullable(),
    category: text(CATEGORY_MAX).nullable(),
    tags: z.array(text(TAG_MAX)).max(TAGS_MAX),
    options: z
      .array(z.object({ name: text(OPTION_TEXT_MAX).min(1), values: z.array(text(OPTION_TEXT_MAX).min(1)).max(OPTION_VALUES_MAX) }).strict())
      .max(2),
    variants: z
      .array(
        z
          .object({
            externalId: text(64).min(1),
            option1: text(OPTION_TEXT_MAX).nullable(),
            option2: text(OPTION_TEXT_MAX).nullable(),
            priceCents: cents,
            compareAtCents: cents,
            sku: text(SKU_MAX).nullable(),
            requiresShipping: z.boolean(),
            quantity: z.number().int().min(0).max(QUANTITY_MAX).nullable(),
          })
          .strict()
      )
      .min(1)
      .max(VARIANTS_MAX),
    images: z
      .array(
        z
          .object({
            src: text(2000).refine(isShopifyCdn),
            alt: text(ALT_MAX).nullable(),
            variantIds: z.array(text(64).min(1)).max(VARIANTS_MAX),
          })
          .strict()
      )
      .max(IMPORT_PHOTOS_DIGITAL),
    kind: z.enum(['physical', 'digital']),
    sourceUrl: text(600).url().nullable(),
    hiddenInStore: z.boolean(),
    look: z.array(z.enum(['third_option', 'no_price', 'no_photo'])).max(3),
    // Checked again against our open types where it is used (validGuess).
    aiGuess: z.object({ department: text(40), productType: text(100) }).strict().nullable(),
  })
  .strict()

// ---------------------------------------------------------------------------
// Into our tables
// ---------------------------------------------------------------------------

export type DraftFields = {
  name: string
  description: string | null
  department: ProductDepartment | null
  product_type: string | null
  tags: string[]
  product_kind: 'physical' | 'digital'
  price_cents: number | null
  compare_at_price_cents: number | null
  shipping_options: 'shipping' | 'digital'
}

export type DraftVariant = {
  option1_name: string | null
  option1_value: string | null
  option2_name: string | null
  option2_value: string | null
  price_cents: number | null
  sku: string | null
  external_id: string
  stock_mode: 'tracked'
  quantity: number
  position: number
  is_active: boolean
}

/**
 * The product row's own fields. Department and Type are the guess from the
 * product's words or the AI (guessDepartment.ts); the owner checks them.
 */
export function draftFields(p: ImportedProduct): DraftFields {
  const prices = p.variants.map((v) => v.priceCents).filter((c): c is number => c !== null)
  const price = prices.length ? Math.min(...prices) : null
  const compare = p.variants.map((v) => v.compareAtCents).filter((c): c is number => c !== null)
  const compareAt = price && compare.length ? Math.max(...compare) : null
  const type = departmentFor(p)
  return {
    name: p.name,
    description: p.description || null,
    department: type?.department ?? null,
    product_type: type?.productType ?? null,
    tags: p.tags,
    product_kind: p.kind,
    price_cents: price,
    compare_at_price_cents: compareAt && price && compareAt > price ? compareAt : null,
    shipping_options: p.kind === 'digital' ? 'digital' : 'shipping',
  }
}

/**
 * Variants as rows. Stock is tracked: the CSV's count when it has one,
 * otherwise 0, and Send for Review asks the owner to set it.
 */
export function draftVariants(p: ImportedProduct): DraftVariant[] {
  const [o1, o2] = p.options
  return p.variants.map((v, i) => ({
    option1_name: o1 ? o1.name : null,
    option1_value: o1 ? v.option1 : null,
    option2_name: o2 ? o2.name : null,
    option2_value: o2 ? v.option2 : null,
    price_cents: v.priceCents,
    sku: v.sku,
    external_id: v.externalId,
    stock_mode: 'tracked',
    quantity: v.quantity ?? 0,
    position: i,
    is_active: true,
  }))
}

export type StockRow = { is_active: boolean; stock_mode: string; quantity: number }

/** An imported physical product can't go for review with no stock set. */
export const IMPORT_STOCK_PROBLEM = 'Set the stock for at least 1 variant, or choose Unlimited.'

export function importStockProblem(source: string | null | undefined, kind: string, variants: readonly StockRow[]): string | null {
  if (source !== 'shopify' || kind !== 'physical') return null
  const active = variants.filter((v) => v.is_active)
  if (active.length === 0) return null
  return active.every((v) => v.stock_mode === 'tracked' && v.quantity === 0) ? IMPORT_STOCK_PROBLEM : null
}

/**
 * At Send for Review: a product brought in from a store link that isn't the
 * website on the owner's page waits for a person. A CSV import has no link.
 */
export function importStoreMismatch(
  source: string | null | undefined,
  sourceUrl: string | null | undefined,
  websiteUrl: string | null | undefined
): boolean {
  if (source !== 'shopify' || !sourceUrl) return false
  let host: string
  try {
    host = new URL(sourceUrl).hostname
  } catch {
    return true
  }
  return !sameStore([host], websiteUrl)
}

/** "48 Products Found · 3 Need a Look" */
export function countLine(products: readonly ImportedProduct[]): string {
  const look = products.filter((p) => p.look.length > 0).length
  const found = `${products.length} ${products.length === 1 ? 'Product' : 'Products'} Found`
  return look ? `${found} · ${look} ${look === 1 ? 'Needs' : 'Need'} a Look` : found
}
