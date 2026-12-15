// =============================================================================
// Ticket 222: the product editor's rules, without a database
// =============================================================================
// The schema (strict, no review fields from the seller), the photo rules from
// 355 (upload decision, moves after upload, the publish gate), restricted
// categories, the review decision, digital file types and the variant grid.
// The database half of the gate is in tests/migrations/product-editor.test.ts.
// =============================================================================

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'

const h = vi.hoisted(() => ({
  flags: {} as Record<string, boolean>,
  createClient: vi.fn(),
  createServiceClient: vi.fn(),
}))

vi.mock('@/lib/env', () => ({ APP_ENV: 'preview', isFeatureEnabled: (f: string) => h.flags[f] ?? false }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: h.createClient,
  createServiceClient: h.createServiceClient,
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/analytics/server', () => ({ trackServerEvent: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))

import { photoListSchema, productSaveSchema, variantLabel } from '@/lib/marketplace/productSchema'
import {
  AI_NEEDS_SLOT_CODE,
  AI_REJECTED_CODE,
  REAL_CONFIRM_CODE,
  decideProductPhoto,
  photoGateProblems,
  stricterAiKind,
  type GatePhoto,
} from '@/lib/marketplace/photoPolicy'
import { restrictedCategoryFor } from '@/lib/marketplace/restricted'
import { productStage, reviewOnSend, type ReviewInput } from '@/lib/marketplace/productReview'
import { AI_STAYS_STYLED_ERROR, photoMove } from '@/lib/marketplace/productPhotos'
import { DIGITAL_FILE_TYPES, cleanFilename, digitalFileExt } from '@/lib/marketplace/digitalFileTypes'
import { buildVariants, type EditorVariant } from '@/components/marketplace/editor/VariantsEditor'
import { saveProduct } from '@/lib/marketplace/productSave'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ProductEditor, type EditorProduct } from '@/components/marketplace/editor/ProductEditor'

const read = (f: string) => readFileSync(path.resolve(process.cwd(), f), 'utf8')
const LISTING = '11111111-1111-4111-8111-111111111111'
const PHOTO = (n: number) => `22222222-2222-4222-8222-${String(n).padStart(12, '0')}`

function form(overrides: Record<string, string> = {}): Record<string, string> {
  return {
    listing_id: LISTING,
    intent: 'draft',
    product_kind: 'physical',
    name: 'Shea Butter Cream',
    department: 'beauty_hair',
    product_type: 'Skin & Body',
    options: JSON.stringify([{ name: 'Size', values: ['Small', 'Large'] }]),
    variants: JSON.stringify([
      { option1_value: 'Small', price: '12.00', stock_mode: 'tracked', quantity: 4, is_active: true, looks_different: false },
      { option1_value: 'Large', price: '20', stock_mode: 'unlimited', quantity: 0, is_active: true, looks_different: false },
    ]),
    return_policy_days: '30',
    ...overrides,
  }
}

const variant = (over: Record<string, unknown> = {}) => ({
  option1_value: null,
  price: '10',
  stock_mode: 'tracked',
  quantity: 1,
  is_active: true,
  looks_different: false,
  ...over,
})

describe('productSaveSchema', () => {
  it('accepts a physical product with 2 sizes and reads the prices as cents', () => {
    const out = productSaveSchema.parse(form())
    expect(out.variants.map((v) => v.price)).toEqual([1200, 2000])
    expect(out.return_policy_days).toBe(30)
  })

  it.each(['review_status', 'approved_at', 'status', 'created_by', 'cover_image_url'])(
    'refuses an unknown field: %s',
    (field) => {
      const out = productSaveSchema.safeParse(form({ [field]: 'approved' }))
      expect(out.success).toBe(false)
      expect(out.error?.issues.some((i) => i.code === 'unrecognized_keys')).toBe(true)
    }
  )

  it('refuses negative stock', () => {
    const out = productSaveSchema.safeParse(
      form({ options: '[]', variants: JSON.stringify([variant({ quantity: -1 })]) })
    )
    expect(out.success).toBe(false)
  })

  it.each(['0', '0.00', '-5', 'free'])('refuses the price %s', (price) => {
    const out = productSaveSchema.safeParse(form({ options: '[]', variants: JSON.stringify([variant({ price })]) }))
    expect(out.success).toBe(false)
  })

  it('refuses more than 2 options', () => {
    const options = ['Size', 'Colour', 'Scent'].map((name) => ({ name, values: ['A'] }))
    const out = productSaveSchema.safeParse(form({ options: JSON.stringify(options) }))
    expect(out.success).toBe(false)
  })

  it('refuses an unknown field inside a variant', () => {
    const out = productSaveSchema.safeParse(
      form({ options: '[]', variants: JSON.stringify([variant({ price_cents: 1 })]) })
    )
    expect(out.success).toBe(false)
  })

  it('refuses a variant that does not match the options, and a duplicate', () => {
    const wrong = productSaveSchema.safeParse(
      form({ variants: JSON.stringify([variant({ option1_value: 'Huge' })]) })
    )
    expect(wrong.success).toBe(false)
    const twice = productSaveSchema.safeParse(
      form({
        options: JSON.stringify([{ name: 'Size', values: ['Small'] }]),
        variants: JSON.stringify([variant({ option1_value: 'Small' }), variant({ option1_value: 'Small' })]),
      })
    )
    expect(twice.success).toBe(false)
  })

  it('refuses a type from another department', () => {
    expect(productSaveSchema.safeParse(form({ product_type: 'Seafood' })).success).toBe(false)
  })

  it('needs a compare-at price above every variant', () => {
    expect(productSaveSchema.safeParse(form({ compare_at_price: '15' })).success).toBe(false)
    expect(productSaveSchema.safeParse(form({ compare_at_price: '25' })).success).toBe(true)
  })

  it('takes only None, 14 or 30 days for returns', () => {
    expect(productSaveSchema.safeParse(form({ return_policy_days: '7' })).success).toBe(false)
    expect(productSaveSchema.parse(form({ return_policy_days: '0' })).return_policy_days).toBe(0)
  })
})

describe('photoListSchema', () => {
  const photo = (n: number, kind: string) => ({ id: PHOTO(n), kind, alt: null, variant_id: null, confirmed: true })

  it('refuses more than 8 photos', () => {
    const photos = Array.from({ length: 9 }, (_, i) => photo(i, i === 0 ? 'main' : 'real'))
    expect(photoListSchema.safeParse(photos).success).toBe(false)
  })

  it('refuses more than 6 Styled images', () => {
    const photos = [photo(0, 'main'), ...Array.from({ length: 7 }, (_, i) => photo(i + 1, 'styled'))]
    expect(photoListSchema.safeParse(photos).success).toBe(false)
  })

  it('refuses 2 Main photos and a photo listed twice', () => {
    expect(photoListSchema.safeParse([photo(0, 'main'), photo(1, 'main')]).success).toBe(false)
    expect(photoListSchema.safeParse([photo(0, 'main'), photo(0, 'real')]).success).toBe(false)
  })

  it('refuses a review field on a photo', () => {
    expect(photoListSchema.safeParse([{ ...photo(0, 'main'), review_status: 'ok' }]).success).toBe(false)
  })
})

describe('decideProductPhoto (355)', () => {
  const base = { productKind: 'physical' as const, slot: 'real' as const, aiKind: null, hold: false, confirmed: true }

  it('takes a clean, ticked real photo', () => {
    expect(decideProductPhoto(base)).toEqual({ ok: true, reviewStatus: 'ok' })
  })

  it('needs the tick in Main or Real, not in Styled', () => {
    expect(decideProductPhoto({ ...base, confirmed: false })).toMatchObject({ ok: false, code: REAL_CONFIRM_CODE })
    expect(decideProductPhoto({ ...base, slot: 'styled', confirmed: false })).toEqual({ ok: true, reviewStatus: 'ok' })
  })

  it('refuses a fully AI-made image anywhere on a physical product', () => {
    for (const slot of ['main', 'real', 'styled'] as const) {
      expect(decideProductPhoto({ ...base, slot, aiKind: 'generated' })).toMatchObject({ ok: false, code: AI_REJECTED_CODE })
    }
  })

  it('asks to move an AI-edited photo to Styled; No holds it for a person', () => {
    expect(decideProductPhoto({ ...base, aiKind: 'edited' })).toMatchObject({ ok: false, code: AI_NEEDS_SLOT_CODE })
    expect(decideProductPhoto({ ...base, aiKind: 'edited', hold: true })).toEqual({ ok: true, reviewStatus: 'held' })
    expect(decideProductPhoto({ ...base, slot: 'styled', aiKind: 'edited' })).toEqual({ ok: true, reviewStatus: 'ok' })
  })

  it('records the check on a digital product without blocking', () => {
    expect(decideProductPhoto({ ...base, productKind: 'digital', aiKind: 'generated', confirmed: false })).toEqual({
      ok: true,
      reviewStatus: 'ok',
    })
  })

  it('a browser hint can only make an upload stricter', () => {
    expect(stricterAiKind(null, 'edited')).toBe('edited')
    expect(stricterAiKind('edited', 'generated')).toBe('generated')
    expect(stricterAiKind('generated', null)).toBe('generated')
    expect(stricterAiKind(null, null)).toBeNull()
  })
})

describe('photoGateProblems (the publish gate)', () => {
  const p = (kind: GatePhoto['kind'], over: Partial<GatePhoto> = {}): GatePhoto => ({
    kind,
    review_status: 'ok',
    real_confirmed_at: '2026-12-11T00:00:00Z',
    variant_id: null,
    ...over,
  })

  it('passes with a real Main and 1 more real photo', () => {
    expect(photoGateProblems([p('main'), p('real')], [])).toEqual([])
  })

  it('needs a Main, and 2 real photos in all', () => {
    expect(photoGateProblems([p('real'), p('real')], [])).toContain('Add a real Main photo.')
    expect(photoGateProblems([p('main')], [])).toContain('Add at least 1 more real photo.')
  })

  it('does not count Styled, held or unticked photos', () => {
    expect(photoGateProblems([p('main'), p('styled')], [])).toHaveLength(1)
    expect(photoGateProblems([p('main'), p('real', { review_status: 'held' })], [])).toHaveLength(1)
    expect(photoGateProblems([p('main', { real_confirmed_at: null }), p('real')], [])).toHaveLength(2)
  })

  it('needs a real photo of a variant that looks different', () => {
    const variants = [
      { id: 'v1', is_active: true, looks_different: true, label: 'Black' },
      { id: 'v2', is_active: false, looks_different: true, label: 'Gold' },
    ]
    expect(photoGateProblems([p('main'), p('real')], variants)).toEqual(['Add a real photo of Black.'])
    expect(photoGateProblems([p('main'), p('real', { variant_id: 'v1' })], variants)).toEqual([])
  })
})

describe('photoMove (arranging after upload)', () => {
  const now = '2026-12-11T12:00:00Z'
  const clean = { kind: 'styled' as const, review_status: 'ok', real_confirmed_at: null, provenance: { kind: null } }

  it('moving into Real needs the tick, and the tick is stamped', () => {
    expect(photoMove('physical', clean, { kind: 'real', confirmed: false }, 'u1', now)).toMatchObject({ ok: false })
    const ok = photoMove('physical', clean, { kind: 'real', confirmed: true }, 'u1', now)
    expect(ok).toMatchObject({ ok: true, update: { kind: 'real', real_confirmed_at: now, real_confirmed_by: 'u1' } })
  })

  it('an AI-tagged photo stays in Styled', () => {
    const edited = { ...clean, provenance: { kind: 'edited' } }
    expect(photoMove('physical', edited, { kind: 'main', confirmed: true }, 'u1', now)).toEqual({
      ok: false,
      error: AI_STAYS_STYLED_ERROR,
    })
  })

  it('a held photo moved to Styled shows as Styled and loses the tick', () => {
    const held = { kind: 'real' as const, review_status: 'held', real_confirmed_at: now, provenance: { kind: 'edited' } }
    expect(photoMove('physical', held, { kind: 'styled', confirmed: false }, 'u1', now)).toEqual({
      ok: true,
      update: { kind: 'styled', real_confirmed_at: null, real_confirmed_by: null, review_status: 'ok' },
    })
    // Staying where it is keeps its place in the queue.
    expect(photoMove('physical', held, { kind: 'real', confirmed: true }, 'u1', now)).toEqual({
      ok: true,
      update: { kind: 'real' },
    })
  })

  it('never writes review_status into Main or Real', () => {
    const ok = photoMove('physical', clean, { kind: 'main', confirmed: true }, 'u1', now)
    expect(ok.ok && 'review_status' in ok.update).toBe(false)
  })
})

describe('restrictedCategoryFor', () => {
  it.each([
    ['grocery_pantry', 'Drinks', 'food'],
    ['beauty_hair', 'Hair Care', 'cosmetics'],
    ['beauty_hair', 'Tools & Accessories', null],
    ['clothing_shoes', 'Kids', 'childrens'],
    ['clothing_shoes', 'Women', null],
    ['health_wellness', 'Vitamins & Supplements', 'supplements'],
    ['health_wellness', 'Fitness', null],
    ['health_wellness', 'Personal Care', 'cosmetics'],
    ['health_wellness', null, 'supplements'],
    ['home_kitchen', 'Candles & Home Fragrance', null],
  ] as const)('%s / %s → %s', (department, type, expected) => {
    expect(restrictedCategoryFor(department, type)).toBe(expected)
  })
})

describe('reviewOnSend and productStage', () => {
  const base: ReviewInput = {
    trust: 'new',
    current: 'pending',
    restricted: false,
    restrictedApprovedBefore: false,
    alreadyQueued: false,
    random: () => 0.99,
  }

  it('a new seller waits for a person', () => {
    const out = reviewOnSend(base)
    expect(out).toMatchObject({ reviewStatus: 'pending', approveNow: false })
    expect(out.queue?.details.reason).toBe('new_seller')
    expect(reviewOnSend({ ...base, alreadyQueued: true }).queue).toBeNull()
  })

  it('a trusted seller goes live, with a spot check now and then', () => {
    expect(reviewOnSend({ ...base, trust: 'trusted' })).toEqual({ reviewStatus: 'approved', approveNow: true, queue: null })
    expect(reviewOnSend({ ...base, trust: 'trusted', random: () => 0 }).queue?.details.reason).toBe('spot_check')
  })

  it("a trusted seller's first restricted product waits, the next does not", () => {
    expect(reviewOnSend({ ...base, trust: 'trusted', restricted: true }).reviewStatus).toBe('pending')
    expect(
      reviewOnSend({ ...base, trust: 'trusted', restricted: true, restrictedApprovedBefore: true }).reviewStatus
    ).toBe('approved')
  })

  it("a new seller's edit to an approved product stays live and is looked at again", () => {
    const out = reviewOnSend({ ...base, current: 'approved' })
    expect(out).toMatchObject({ reviewStatus: 'approved', approveNow: false })
    expect(out.queue?.details.reason).toBe('edited_after_approval')
  })

  it('maps status and review to what the seller sees', () => {
    expect(productStage('draft', 'pending')).toBe('draft')
    expect(productStage('active', 'pending')).toBe('in_review')
    expect(productStage('active', 'approved')).toBe('live')
    expect(productStage('active', 'rejected')).toBe('not_approved')
    expect(productStage('archived', 'approved')).toBe('archived')
  })
})

describe('digital file types', () => {
  const bytes = (...b: number[]) => new Uint8Array([...b, ...new Array(16).fill(0)].slice(0, 16))
  const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0))

  it('reads the extension, and refuses what we do not sell', () => {
    expect(digitalFileExt('Recipe Book.PDF')).toBe('pdf')
    expect(digitalFileExt('beat.mp3')).toBe('mp3')
    expect(digitalFileExt('setup.exe')).toBeNull()
    expect(digitalFileExt('noextension')).toBeNull()
  })

  it('checks the first bytes against the type', () => {
    expect(DIGITAL_FILE_TYPES.pdf.matches(bytes(...ascii('%PDF-1.7')))).toBe(true)
    expect(DIGITAL_FILE_TYPES.pdf.matches(bytes(0x50, 0x4b, 0x03, 0x04))).toBe(false)
    expect(DIGITAL_FILE_TYPES.zip.matches(bytes(0x50, 0x4b, 0x03, 0x04))).toBe(true)
    expect(DIGITAL_FILE_TYPES.wav.matches(bytes(...ascii('RIFF'), 0, 0, 0, 0, ...ascii('WAVE')))).toBe(true)
    expect(DIGITAL_FILE_TYPES.mp4.matches(bytes(0, 0, 0, 0x20, ...ascii('ftypisom')))).toBe(true)
    expect(DIGITAL_FILE_TYPES.mp3.matches(bytes(...ascii('ID3')))).toBe(true)
    expect(DIGITAL_FILE_TYPES.png.matches(bytes(0xff, 0xd8, 0xff))).toBe(false)
  })

  it('cleans a filename for showing and downloading', () => {
    expect(cleanFilename('C:\\Users\\me\\My "Book".pdf')).toBe('My Book.pdf')
    expect(cleanFilename('../../etc/passwd')).toBe('passwd')
    expect(cleanFilename('a\u0000b.pdf')).toBe('ab.pdf')
    expect(cleanFilename('')).toBe('download')
  })
})

describe('buildVariants', () => {
  const row = (a: string | null, b: string | null, price = ''): EditorVariant => ({
    option1_value: a,
    option2_value: b,
    price,
    sku: '',
    stock_mode: 'tracked',
    quantity: 0,
    is_active: true,
    looks_different: false,
  })

  it('makes 1 row with no options', () => {
    expect(buildVariants([], [])).toEqual([row(null, null)])
  })

  it('makes every combination of 2 options', () => {
    const rows = buildVariants(
      [
        { name: 'Size', values: ['S', 'L'] },
        { name: 'Colour', values: ['Black', 'Gold'] },
      ],
      []
    )
    expect(rows.map(variantLabel)).toEqual(['S / Black', 'S / Gold', 'L / Black', 'L / Gold'])
  })

  it('keeps rows the seller filled in and starts new ones from the first price', () => {
    const previous = [{ ...row('S', null, '12.00'), id: 'keep', quantity: 3 }]
    const rows = buildVariants([{ name: 'Size', values: ['S', 'M'] }], previous)
    expect(rows[0]).toMatchObject({ id: 'keep', quantity: 3 })
    expect(rows[1]).toMatchObject({ option1_value: 'M', price: '12.00', quantity: 0 })
  })
})

describe('a seller cannot approve their own product', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    h.flags = { marketplaceOpen: true, cart: true }
    h.createClient.mockResolvedValue({
      auth: { getUser: async () => ({ data: { user: { id: 'seller-1' } } }) },
    })
  })

  it.each(['review_status', 'approved_at'])('a form carrying %s is refused before any table is touched', async (field) => {
    const fd = new FormData()
    for (const [k, v] of Object.entries(form({ [field]: field === 'review_status' ? 'approved' : '2026-12-11' }))) {
      fd.append(k, v)
    }
    const out = await saveProduct(fd, 'create')
    expect(out && 'error' in out).toBe(true)
    expect(h.createServiceClient).not.toHaveBeenCalled()
  })

  it('review_status is only ever written from reviewOnSend', () => {
    const src = read('lib/marketplace/productSave.ts')
    const writes = src.match(/review_status:/g) ?? []
    // One field in a type, one in the update built from the outcome.
    expect(src).toMatch(/review_status: outcome\.reviewStatus/)
    expect(writes.length).toBeLessThanOrEqual(2)
  })

  it('the photo list save never takes review_status from the seller', () => {
    const src = read('lib/marketplace/productPhotos.ts')
    expect(src).not.toMatch(/review_status: p\./)
  })

  it('product photos go through prepareImage, which strips GPS', () => {
    expect(read('lib/marketplace/productImages.ts')).toMatch(/await prepareImage\(/)
  })
})

describe('the editor form sends only fields the schema knows', () => {
  // The schema is strict, so a stray named input fails every save with
  // "Something went wrong". This renders each version of the form and checks
  // each name against the schema.
  const known = new Set([...Object.keys(productSaveSchema.shape), '$ACTION_ID'])
  const names = (html: string) => [...html.matchAll(/\sname="([^"]+)"/g)].map((m) => m[1]!)
  const action = async () => null
  const product = (over: Partial<EditorProduct>): EditorProduct => ({
    id: PHOTO(1),
    listing_id: LISTING,
    product_kind: 'physical',
    name: 'Shea Butter Cream',
    description: '',
    department: 'beauty_hair',
    product_type: 'Skin & Body',
    tags: '',
    compare_at_price: '',
    low_stock_threshold: null,
    shipping_profile_id: null,
    return_policy_days: 30,
    return_policy_note: '',
    restricted_category: 'cosmetics',
    restricted_attested: false,
    made_with_ai: false,
    status: 'draft',
    ...over,
  })
  const variants = [
    { option1_value: null, option2_value: null, price: '12.00', sku: '', stock_mode: 'tracked' as const, quantity: 1, is_active: true, looks_different: false },
  ]

  it.each([
    ['new', undefined],
    ['edit, physical and restricted', product({})],
    ['edit, digital', product({ product_kind: 'digital', department: 'home_kitchen', product_type: 'Books & Stationery', restricted_category: null })],
  ])('%s', (_label, p) => {
    const html = renderToStaticMarkup(
      createElement(ProductEditor, {
        action,
        listings: [{ id: LISTING, name: 'Fixture Page' }],
        product: p,
        options: [],
        variants,
        shippingProfiles: [],
      })
    )
    const sent = names(html)
    expect(sent).toContain('product_kind')
    expect(sent.filter((n) => !known.has(n))).toEqual([])
  })
})
