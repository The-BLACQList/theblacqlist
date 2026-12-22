// =============================================================================
// Ticket 402: the import finds the category
// =============================================================================
// Brown Sugar Babe sells body oils, perfume oils and merch, and the import
// left it on Cafes & Coffee. This pins the product read (Shopify's public
// list, robots, caps), the rules ranking, the fill pass's pick (codes only,
// dropped alone), the review row (ticked only when the page must move) and the
// owner action's gates. Nothing here reaches a database, the network or a model.
// =============================================================================

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  flag: true,
  user: { id: 'owner-1' } as { id: string } | null,
  fetched: [] as Array<{ url: string; accept?: string }>,
  response: null as { body: string; contentType: string; url?: string } | null,
  listing: null as Record<string, unknown> | null,
  categories: {} as Record<string, { id: string; name: string; slug: string; parent_id: string | null; is_active: boolean }>,
  updates: [] as Array<{ table: string; values: Record<string, unknown>; eqs: Array<[string, unknown]> }>,
  revalidated: [] as string[],
}))

vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('next/cache', () => ({ revalidatePath: (p: string) => h.revalidated.push(p) }))
vi.mock('@/lib/dashboard/revalidateEditors', () => ({ revalidateOwnerEditors: () => undefined }))
vi.mock('@/lib/dashboard/guard', () => ({ getOwnerSession: async () => (h.user ? { user: h.user } : null) }))
vi.mock('@/lib/env', async (orig) => {
  const real = await orig<typeof import('@/lib/env')>()
  return { ...real, isFeatureEnabled: (flag: string) => (flag === 'importFullFill' ? h.flag : false) }
})
vi.mock('@/lib/import/safe-fetch', async (orig) => {
  const real = await orig<typeof import('@/lib/import/safe-fetch')>()
  return {
    ...real,
    safeFetch: async (url: string, opts: { accept?: string } = {}) => {
      h.fetched.push({ url, accept: opts.accept })
      if (!h.response) throw new real.SafeFetchError('not_found', 'missing')
      return { url: h.response.url ?? url, status: 200, contentType: h.response.contentType, body: Buffer.from(h.response.body) }
    },
  }
})

/** Just enough of the query builder for updateCategoryAction. */
function fakeClient() {
  return {
    from(table: string) {
      const eqs: Array<[string, unknown]> = []
      let values: Record<string, unknown> | null = null
      let ids: string[] | null = null
      const q = {
        select: () => q,
        eq: (col: string, v: unknown) => {
          eqs.push([col, v])
          return values ? Object.assign(Promise.resolve(done()), q) : q
        },
        is: () => q,
        order: () => q,
        in: (_col: string, list: string[]) => {
          ids = list
          return Promise.resolve({ data: list.map((id) => h.categories[id]).filter(Boolean), error: null })
        },
        update: (v: Record<string, unknown>) => {
          values = v
          return q
        },
        maybeSingle: async () => {
          if (table === 'listings') return { data: h.listing, error: null }
          const id = eqs.find(([c]) => c === 'id')?.[1] as string
          return { data: h.categories[id] ?? null, error: null }
        },
      }
      const done = () => {
        if (values && eqs.length === 2) h.updates.push({ table, values, eqs: [...eqs] })
        return { error: null }
      }
      void ids
      return q
    },
  }
}
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => fakeClient() }))

const { looksLikeShopify, parseProductsJson, MAX_PRODUCT_NAMES, SHOPIFY_PRODUCTS_PATH } = await import('@/lib/import/products')
const { readShopifyProducts } = await import('@/lib/import/siteImportCore')
const { pickMorePages } = await import('@/lib/import/morePages')
const { rankCategories, clearLeader, SCHEMA_TYPE_CATEGORIES } = await import('@/lib/import/categoryFromSite')
const { buildSiteFillPromptVars, parseSiteFill, mockSiteFillResponse, SITE_FILL_PROMPT_MAX, SITE_FILL_PRODUCTS_MAX } =
  await import('@/lib/ai/siteFill')
const { fillTemplate } = await import('@/lib/ai/provider')
const { PROMPT_TEMPLATES } = await import('@/lib/ai/prompts')
const { fillRows, CATEGORY_NOTE } = await import('@/lib/import/fillRows')
const { EMPTY_SITE_FILL } = await import('@/lib/ai/siteFill')
const { updateCategoryAction } = await import('@/lib/actions/dashboard/updateCategory')
const { readSite } = await import('@/lib/import/read-site')
type GuideCategory = import('@/lib/categories/sorting-guide').GuideCategory
type PageNow = import('@/lib/import/ownerImport').PageNow

// ── The seed tree, as sorting-guide.test.ts reads it ─────────────────────────
const seed = readFileSync(resolve(process.cwd(), 'supabase/seed.sql'), 'utf8')
const ROW = /\('([0-9a-f-]+)',\s*'((?:[^']|'')*)',\s*'([a-z0-9-]+)',\s*(NULL|'[0-9a-f-]+'),\s*\d+,\s*(true|false)/g
const CATS: GuideCategory[] = [...seed.matchAll(ROW)]
  .filter((m) => m[5] === 'true')
  .map((m) => ({
    id: m[1] ?? '',
    name: (m[2] ?? '').replace(/''/g, "'"),
    slug: m[3] ?? '',
    parent_id: m[4] === 'NULL' ? null : (m[4] ?? '').slice(1, -1),
  }))
const cat = (slug: string): GuideCategory => {
  const c = CATS.find((x) => x.slug === slug)
  if (!c) throw new Error(`no seed category ${slug}`)
  return c
}

// Brown Sugar Babe's first 30 public products (names and types), 2026-12-18.
const BSB: Array<[string, string]> = [
  ['Satin Bonnets', 'Merchandise'], ['Tumbler', 'Merchandise'], ['Keychain Teddy Bear', 'Merchandise'],
  ['Teddy Bear', 'Merchandise'], ['Sophisticated Hoodie', 'Merchandise'], ['Sophisticated Crewneck', 'Merchandise'],
  ['Satin Scarf', 'Merchandise'], ['Velvet Robe', 'Merchandise'], ['Ornament', 'Merchandise'],
  ['Necklace', 'Merchandise'], ['Hot Chocolate Mug', 'Merchandise'], ['Leather Duffle Bag', 'Merchandise'],
  ['I Smell Good Hoodie', 'Merchandise'], ['Sweatsuit', 'Merchandise'], ['Signature Pajamas', 'Merchandise'],
  ['Bottles Up Pajamas', 'Merchandise'], ['Notebook', 'Merchandise'], ['Cozy Blanket', 'Merchandise'],
  ['Golden Holiday Advent Calendar', 'Merchandise'], ['Rebellious inspired by The Irreverents', 'Body Oil'],
  ['Forbidden Flower inspired by Fleur Narcotique', 'Body Oil'], ['Wonder of the World inspired by 10019 Wonders', 'Body Oil'],
  ['Painkiller inspired by My Sweetest Morphine', 'Body Oil'], ['Jagged Edge inspired by Spiky Muse', 'Body Oil'],
  ['Crimson Desert inspired by Scarlet Sands', 'Body Oil'], ['Glitterati inspired by Vesper Glitz', 'Body Oil'],
  ['Ecstasy inspired by Lust in Paradise Extrait', 'Body Oil'], ['Epicurean inspired by The Hedonist Extrait', 'Body Oil'],
  ['London Legend inspired by Brompton Immortals Extrait', 'Body Oil'], ['Rebellious - Perfume Oil', 'Perfume Oil'],
]
const BSB_PRODUCTS = BSB.map(([name, type]) => ({ name, type }))
const shopifyJson = (n: number) =>
  JSON.stringify({
    products: Array.from({ length: n }, (_, i) => ({
      title: `<b>Body Oil ${i}</b>`,
      product_type: 'Body Oil',
      body_html: '<p>secret description</p>',
      variants: [{ price: '28.00' }],
    })),
  })

beforeEach(() => {
  h.flag = true
  h.user = { id: 'owner-1' }
  h.fetched = []
  h.response = null
  h.listing = null
  h.updates = []
  h.revalidated = []
  h.categories = Object.fromEntries(CATS.map((c) => [c.id, { ...c, is_active: true }]))
})

describe('the product read', () => {
  it('knows a Shopify store', () => {
    expect(looksLikeShopify('<script src="//cdn.shopify.com/s/files/x.js"></script>')).toBe(true)
    expect(looksLikeShopify('<script>Shopify.shop = "x.myshopify.com";</script>')).toBe(true)
    expect(looksLikeShopify('<meta name="generator" content="Shopify">')).toBe(true)
    expect(looksLikeShopify('<html><body>Squarespace</body></html>')).toBe(false)
  })

  it('keeps names and types only, at most 30, without markup', () => {
    const found = parseProductsJson(shopifyJson(40))
    expect(found).toHaveLength(MAX_PRODUCT_NAMES)
    expect(found[0]).toEqual({ name: 'Body Oil 0', type: 'Body Oil' })
    expect(JSON.stringify(found)).not.toMatch(/secret|28\.00/)
    expect(parseProductsJson('not json')).toEqual([])
    expect(parseProductsJson('{"nope":1}')).toEqual([])
  })

  it('reads /products.json as JSON, inside robots.txt', async () => {
    h.response = { body: shopifyJson(3), contentType: 'application/json' }
    const found = await readShopifyProducts('https://shop.example', null, Date.now() + 10_000)
    expect(found).toHaveLength(3)
    expect(h.fetched).toEqual([{ url: `https://shop.example${SHOPIFY_PRODUCTS_PATH}`, accept: 'application/json' }])
  })

  it('reads nothing when robots.txt says no, or time is short', async () => {
    h.response = { body: shopifyJson(3), contentType: 'application/json' }
    expect(await readShopifyProducts('https://shop.example', 'User-agent: *\nDisallow: /products', Date.now() + 10_000)).toEqual([])
    expect(await readShopifyProducts('https://shop.example', null, Date.now() + 100)).toEqual([])
    expect(h.fetched).toEqual([])
  })

  it('reads nothing from a page that is not JSON, or lands elsewhere, and never throws', async () => {
    h.response = { body: '<html></html>', contentType: 'text/html' }
    expect(await readShopifyProducts('https://shop.example', null, Date.now() + 10_000)).toEqual([])
    h.response = { body: shopifyJson(3), contentType: 'application/json', url: 'https://other.example/products.json' }
    expect(await readShopifyProducts('https://shop.example', null, Date.now() + 10_000)).toEqual([])
    h.response = null
    expect(await readShopifyProducts('https://shop.example', null, Date.now() + 10_000)).toEqual([])
  })

  it('follows a shop page on other sites', () => {
    const html = '<a href="/shop">Shop</a><a href="/cart">Cart</a>'
    expect(pickMorePages(html, 'https://example.com/')).toEqual([{ url: 'https://example.com/shop', kind: 'shop' }])
  })

  it('keeps the page’s schema.org type', () => {
    const html = `<script type="application/ld+json">{"@type":"CafeOrCoffeeShop","name":"Bean","telephone":"404-555-0100"}</script>`
    expect(readSite(html, 'https://bean.example/').schemaType).toBe('CafeOrCoffeeShop')
    expect(readSite('<p>Hi</p>', 'https://bean.example/').schemaType).toBeNull()
  })
})

describe('the rules ranking', () => {
  const evidence = { name: null, about: null, siteText: null, products: [], schemaType: null }

  it('puts Brown Sugar Babe in Bath & Body, clearly', () => {
    const ranked = rankCategories({ ...evidence, name: 'Brown Sugar Babe', products: BSB_PRODUCTS }, CATS)
    expect(ranked[0]?.slug).toBe('bath-body')
    expect(clearLeader(ranked)?.slug).toBe('bath-body')
    expect(ranked.map((c) => c.slug)).not.toContain('cafes-coffee')
  })

  it('puts a coffee menu in Cafes & Coffee', () => {
    const siteText = '## Home\nFresh coffee roasted daily\nEspresso and coffee drinks\nPastries baked in house'
    expect(rankCategories({ ...evidence, name: 'Bean There', siteText }, CATS)[0]?.slug).toBe('cafes-coffee')
  })

  it('lets the schema.org type tip it', () => {
    const ranked = rankCategories({ ...evidence, name: 'Sweet Spot', schemaType: 'Bakery' }, CATS)
    expect(ranked[0]?.slug).toBe('bakeries-pastry-shops')
  })

  it('only names categories that exist', () => {
    const slugs = new Set(CATS.map((c) => c.slug))
    expect(Object.values(SCHEMA_TYPE_CATEGORIES).flat().filter((s) => !slugs.has(s))).toEqual([])
  })

  it('never offers a group or a Creators category, and keeps the current one in the list', () => {
    const ranked = rankCategories(
      { ...evidence, name: 'Influencer podcast video creator', products: BSB_PRODUCTS },
      CATS,
      cat('cafes-coffee').id
    )
    expect(ranked.length).toBeLessThanOrEqual(6)
    expect(ranked.every((c) => cat(c.slug).parent_id !== null)).toBe(true)
    expect(ranked.map((c) => c.slug)).not.toContain('influencers')
    expect(ranked.map((c) => c.slug)).not.toContain('podcasters')
    expect(ranked.at(-1)?.slug).toBe('cafes-coffee')
  })

  it('uses no leader that only edges ahead', () => {
    expect(clearLeader([])).toBeNull()
    expect(clearLeader([{ id: 'a', name: 'A', slug: 'a', score: 2 }])).toBeNull()
    expect(clearLeader([{ id: 'a', name: 'A', slug: 'a', score: 5 }, { id: 'b', name: 'B', slug: 'b', score: 4 }])).toBeNull()
    expect(clearLeader([{ id: 'a', name: 'A', slug: 'a', score: 8 }, { id: 'b', name: 'B', slug: 'b', score: 4 }])?.id).toBe('a')
  })
})

describe('the fill pass pick', () => {
  const CANDS = [
    { id: 'id-bath', name: 'Bath & Body' },
    { id: 'id-cafe', name: 'Cafes & Coffee' },
  ]
  const CTX = { businessName: 'Brown Sugar Babe', entityType: 'business', siteText: 'Body oils', hasAbout: true }
  const answer = (category: unknown) =>
    JSON.stringify({
      services: [],
      faqs: [],
      hours: null,
      tagline: 'Body oils that smell good',
      foundedYear: null,
      priceRange: null,
      searchTitle: null,
      searchDescription: null,
      about: null,
      category,
    })

  it('maps a listed code to its category', () => {
    const parsed = parseSiteFill(answer('C2'), true, CANDS)
    expect(parsed.ok && parsed.fill.category).toEqual({ id: 'id-cafe', name: 'Cafes & Coffee' })
  })

  it('drops a code it didn’t list, and keeps the rest', () => {
    for (const bad of ['C9', 'Bath & Body', 3, null]) {
      const parsed = parseSiteFill(answer(bad), true, CANDS)
      expect(parsed.ok && parsed.fill.category).toBeNull()
      expect(parsed.ok && parsed.fill.tagline).toBe('Body oils that smell good')
    }
    const old = JSON.parse(answer(null))
    delete old.category
    const parsed = parseSiteFill(JSON.stringify(old), true, CANDS)
    expect(parsed.ok && parsed.fill.category).toBeNull()
  })

  it('lists the candidates and products in the prompt, and asks for null without candidates', () => {
    const { vars } = buildSiteFillPromptVars({ ...CTX, categories: CANDS, products: BSB_PRODUCTS }, { ownerNameTerms: [] })
    expect(vars.category_rule).toContain('C1: Bath & Body')
    expect(vars.category_rule).toContain('C2: Cafes & Coffee')
    expect(vars.product_list).toContain('- Rebellious - Perfume Oil (Perfume Oil)')
    const none = buildSiteFillPromptVars(CTX, { ownerNameTerms: [] }).vars
    expect(none.category_rule).toBe('- "category": null')
    expect(none.product_list).toBe('(none)')
  })

  it('keeps the product list short and the whole prompt under its bound', () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ name: `${'Long product name '.repeat(6)}${i}`, type: 'x'.repeat(60) }))
    const longNames = Array.from({ length: 6 }, (_, i) => ({ id: `c${i}`, name: 'Very long category name '.repeat(5) }))
    const { vars } = buildSiteFillPromptVars(
      { ...CTX, businessName: 'x'.repeat(500), siteText: 'word '.repeat(10_000), hasAbout: false, products: many, categories: longNames },
      { ownerNameTerms: [] }
    )
    expect(vars.product_list!.length).toBeLessThanOrEqual(SITE_FILL_PRODUCTS_MAX)
    expect(fillTemplate(PROMPT_TEMPLATES.SITE_FILL, vars).length).toBeLessThanOrEqual(SITE_FILL_PROMPT_MAX)
  })

  it('has the mock take the first candidate', () => {
    expect(JSON.parse(mockSiteFillResponse('text', true, 2)).category).toBe('C1')
    expect(JSON.parse(mockSiteFillResponse('text', true)).category).toBeNull()
  })
})

describe('the review row', () => {
  const findings = readSite('<p>Hi</p>', 'https://bsb.example/')
  const fill = { ...EMPTY_SITE_FILL, category: { id: cat('bath-body').id, name: 'Bath & Body' } }
  const base: PageNow = {
    name: 'Brown Sugar Babe',
    description: null,
    phone: null,
    email: null,
    websiteUrl: null,
    addressLine1: null,
    state: null,
    zip: null,
    hours: null,
    socials: { instagram: null, facebook: null, twitter: null, tiktok: null, linkedin: null, youtube: null },
    locationLabel: null,
  }
  const opts = { aboutLimit: null, socialsAllowed: true, hasHours: true, hasFacts: true }
  const row = (now: Partial<PageNow>, o: Partial<typeof opts & { hasCategory: boolean }> = {}) =>
    fillRows(findings, fill, { ...base, ...now }, { ...opts, ...o }).find((r) => r.kind === 'category')

  it('starts unticked on a page the owner already filed, and shows where it is now', () => {
    const r = row({ categoryId: cat('cafes-coffee').id, categoryName: 'Cafes & Coffee' })
    expect(r).toMatchObject({
      label: 'Category',
      found: 'Bath & Body',
      current: 'Cafes & Coffee',
      card: 'basics',
      pairs: [['category_id', cat('bath-body').id]],
      note: CATEGORY_NOTE,
      defaultChecked: false,
      locked: null,
    })
  })

  it('starts ticked when the page sits on a group, a retired category or none', () => {
    expect(row({ categoryId: cat('retail-gifts').id, categoryName: 'Retail & Gifts', categoryNeedsMove: true })?.defaultChecked).toBe(true)
    expect(row({ categoryId: null })?.defaultChecked).toBe(true)
  })

  it('is left out when it’s the same category, or on a creator page', () => {
    expect(row({ categoryId: cat('bath-body').id, categoryName: 'Bath & Body' })).toBeUndefined()
    expect(row({ categoryId: null }, { hasCategory: false })).toBeUndefined()
  })

  it('reads in Title Case', () => {
    expect(row({})?.label).toBe('Category')
  })
})

describe('updateCategoryAction', () => {
  const LISTING = '11111111-1111-4111-8111-111111111111'
  const form = (categoryId: string) => {
    const fd = new FormData()
    fd.set('listing_id', LISTING)
    fd.set('category_id', categoryId)
    return fd
  }
  const owned = (over: Record<string, unknown> = {}) => ({
    id: LISTING,
    slug: 'brown-sugar-babe',
    status: 'published',
    entity_type: 'business',
    category_id: cat('cafes-coffee').id,
    cities: { slug: 'atlanta' },
    ...over,
  })

  it('moves the owner’s page to an active subcategory, and nothing else', async () => {
    h.listing = owned()
    const result = await updateCategoryAction(null, form(cat('bath-body').id))
    expect(result).toMatchObject({ success: true })
    expect(h.updates).toEqual([
      {
        table: 'listings',
        values: { category_id: cat('bath-body').id },
        eqs: [
          ['id', LISTING],
          ['owner_user_id', 'owner-1'],
        ],
      },
    ])
    expect(h.revalidated.length).toBe(1)
  })

  it('refuses a page that isn’t theirs, or no session', async () => {
    h.listing = null
    expect(await updateCategoryAction(null, form(cat('bath-body').id))).toHaveProperty('error')
    h.user = null
    expect(await updateCategoryAction(null, form(cat('bath-body').id))).toHaveProperty('error')
    expect(h.updates).toEqual([])
  })

  it('refuses a group, a retired, a Creators or a made-up category', async () => {
    h.listing = owned()
    h.categories[cat('bath-body').id]!.is_active = false
    for (const id of [cat('retail-gifts').id, cat('bath-body').id, cat('influencers').id, 'not-a-uuid']) {
      expect(await updateCategoryAction(null, form(id)), id).toHaveProperty('error')
    }
    expect(h.updates).toEqual([])
  })

  it('refuses a creator page, and is off without the flag', async () => {
    h.listing = owned({ entity_type: 'creator' })
    expect(await updateCategoryAction(null, form(cat('bath-body').id))).toHaveProperty('error')
    h.listing = owned()
    h.flag = false
    expect(await updateCategoryAction(null, form(cat('bath-body').id))).toHaveProperty('error')
    expect(h.updates).toEqual([])
  })
})
