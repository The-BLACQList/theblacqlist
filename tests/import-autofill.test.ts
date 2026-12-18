// Import auto-fill (founder, 2026-12-18): Department and Type from the
// product's own words, the AI fallback's prompt and answer, variant photos,
// and which photos are suggested as Main and Real.

import { describe, expect, it } from 'vitest'
import sharp from 'sharp'

import {
  departmentCallFitsCeilingBound,
  departmentPrompt,
  IMPORT_DEPARTMENT_BATCH,
  IMPORT_DEPARTMENT_CALLS_PER_READ,
  IMPORT_DEPARTMENT_CHOICES,
  IMPORT_DEPARTMENT_ITEM_CHARS,
  itemLine,
  parseDepartmentAnswer,
} from '@/lib/ai/import-department'
import { isPlainBackground } from '@/lib/media/plainBackground'
import { departmentFor, guessDepartmentType, validGuess } from '@/lib/marketplace/import/guessDepartment'
import { importedProductSchema, parseProductsJson, parseShopifyCsv } from '@/lib/marketplace/import/shopify'
import { altSaysNotTheItem, suggestSlots, type SlotCandidate } from '@/lib/marketplace/import/suggestSlots'
import { AI_DEPARTMENT_MAX_ITEMS, type ImportedProduct } from '@/lib/marketplace/import/types'

type Words = Pick<ImportedProduct, 'productType' | 'category' | 'tags' | 'name' | 'description'>
const item = (over: Partial<Words>): Words => ({
  productType: null,
  category: null,
  tags: [],
  name: '',
  description: '',
  ...over,
})
const guess = (over: Partial<Words>) => {
  const g = guessDepartmentType(item(over))
  return g ? `${g.department} / ${g.productType}` : null
}

describe('guessDepartmentType', () => {
  it('keeps the exact Type match first', () => {
    expect(guessDepartmentType(item({ productType: 'Hair Care', name: 'Soy Candle' }))).toMatchObject({
      department: 'beauty_hair',
      productType: 'Hair Care',
      how: 'type',
    })
  })

  it('reads the title, tags, type and category path', () => {
    expect(guess({ name: 'Lavender Soy Candle' })).toBe('home_kitchen / Candles & Home Fragrance')
    expect(guess({ name: 'Sea Moss Gel', tags: ['supplement'] })).toBe('health_wellness / Vitamins & Supplements')
    expect(guess({ name: 'Hibiscus Herbal Tea' })).toBe('health_wellness / Herbal & Tea')
    expect(guess({ name: 'Gold Hoops', category: 'Apparel & Accessories > Jewelry > Earrings' })).toBe(
      'clothing_shoes / Jewelry'
    )
    expect(guess({ name: 'Peach Cobbler' })).toBe('grocery_pantry / Snacks & Sweets')
  })

  it('places clothing by who it is for, Unisex when the product does not say', () => {
    expect(guess({ name: 'Kente Tee' })).toBe('clothing_shoes / Unisex')
    expect(guess({ name: "Women's Kente Tee" })).toBe('clothing_shoes / Women')
    expect(guess({ name: "Men's Kente Tee" })).toBe('clothing_shoes / Men')
    expect(guess({ name: 'Toddler Tee' })).toBe('clothing_shoes / Kids')
    expect(guess({ name: 'Baby Onesie' })).toBe('kids_baby / Clothing')
  })

  it('leaves it to the owner when nothing fits or it is not a product', () => {
    expect(guess({ name: 'The Classic' })).toBeNull()
    expect(guess({ name: 'Gift Card', description: 'Give the gift of candles' })).toBeNull()
    expect(guess({ name: 'Shipping Protection' })).toBeNull()
    // Store pages dressed as products, and things tagged not for sale.
    expect(guess({ name: 'Content: Super-Plush Robe', productType: 'Content', tags: ['Cart Qty Disable', 'redirect'] })).toBeNull()
    expect(guess({ name: 'Sparkle Cookies', productType: 'Cookies', tags: ['no_purchase'] })).toBeNull()
  })

  it('reads real store wording from the fill-rate check', () => {
    // Plurals ending in -ies: "Cookies" is a cookie.
    expect(guess({ name: 'Soft Baked Lemon', productType: 'Cookies', tags: ['Soft Baked Cookies'] })).toBe('grocery_pantry / Snacks & Sweets')
    expect(guess({ name: 'Fudge Brownies' })).toBe('grocery_pantry / Snacks & Sweets')
    // Pads and intimate wash are Personal Care, and "herbal" alone is not tea.
    expect(guess({ name: 'Organic Cotton Heavy Flow Overnight Pads', productType: 'Herbal Pads', tags: ['Menstrual'] })).toBe(
      'health_wellness / Personal Care'
    )
    expect(guess({ name: 'Cooling Intimate Wash', productType: 'Feminine Wash' })).toBe('health_wellness / Personal Care')
    expect(guess({ name: 'Elderberry Herbal Tea' })).toBe('health_wellness / Herbal & Tea')
    // Hair clips are a beauty tool, not a clothing accessory.
    // "Accessories" alone says nothing about which kind: the other words decide.
    expect(guess({ name: 'Wick Trimmer', productType: 'Accessories', description: 'Brass wick trimmer.' })).toBe('home_kitchen / Candles & Home Fragrance')
    expect(guess({ name: 'Sectioning Clips (4pcs)', productType: 'Styling Accessories', tags: ['Hair Accessories'] })).toBe(
      'beauty_hair / Tools & Accessories'
    )
  })

  it('never answers with a department closed to sellers', () => {
    const closed = ['Fresh Salmon Fillet', 'Grass Fed Ground Beef', 'Farm Eggs'].map((name) => guessDepartmentType(item({ name })))
    for (const g of closed) expect(g?.department).not.toBe('produce_meat_seafood')
  })
})

describe('validGuess and departmentFor', () => {
  it('takes an open department and one of its types, nothing else', () => {
    expect(validGuess({ department: 'home_kitchen', productType: 'Cleaning' })).toEqual({ department: 'home_kitchen', productType: 'Cleaning' })
    expect(validGuess({ department: 'home_kitchen', productType: 'Hair Care' })).toBeNull()
    expect(validGuess({ department: 'produce_meat_seafood', productType: 'Produce' })).toBeNull()
    expect(validGuess({ department: 'weapons', productType: 'Knives' })).toBeNull()
    expect(validGuess('home_kitchen')).toBeNull()
  })

  it('uses the words first, then the AI answer', () => {
    const base = { ...item({ name: 'The Classic' }), aiGuess: { department: 'home_kitchen', productType: 'Decor & Art' } } as ImportedProduct
    expect(departmentFor(base)).toEqual({ department: 'home_kitchen', productType: 'Decor & Art' })
    expect(departmentFor({ ...base, name: 'Lavender Soy Candle' })).toEqual({
      department: 'home_kitchen',
      productType: 'Candles & Home Fragrance',
    })
    expect(departmentFor({ ...base, aiGuess: { department: 'produce_meat_seafood', productType: 'Seafood' } })).toBeNull()
  })
})

describe('AI fallback prompt and answer', () => {
  it('offers open departments only', () => {
    expect(IMPORT_DEPARTMENT_CHOICES.some((c) => c.department === 'produce_meat_seafood')).toBe(false)
    expect(IMPORT_DEPARTMENT_CHOICES.length).toBeGreaterThan(20)
  })

  it('cuts each product to the item limit and keeps one line each', () => {
    const line = itemLine(3, { name: 'A\nlong\nname', productType: null, category: null, tags: [], description: 'x'.repeat(1000) })
    expect(line.startsWith('3. A long name | about: ')).toBe(true)
    expect(line.length).toBe(IMPORT_DEPARTMENT_ITEM_CHARS)
    expect(line).not.toContain('\n')
    const many = Array.from({ length: 30 }, () => ({ name: 'x', productType: null, category: null, tags: [], description: '' }))
    expect(departmentPrompt(many).split('\n')).toHaveLength(IMPORT_DEPARTMENT_BATCH + 1)
  })

  it('reads a well-formed answer and drops anything else', () => {
    const candles = IMPORT_DEPARTMENT_CHOICES.findIndex((c) => c.productType === 'Candles & Home Fragrance')
    const text = JSON.stringify({ items: [{ i: 0, t: candles }, { i: 1, t: -1 }, { i: 2, t: 9999 }, { i: 9, t: candles }, { i: 0, t: 0 }] })
    expect(parseDepartmentAnswer(text, 3)).toEqual([{ department: 'home_kitchen', productType: 'Candles & Home Fragrance' }, null, null])
    expect(parseDepartmentAnswer('not json', 2)).toEqual([null, null])
    expect(parseDepartmentAnswer('{"items":"x"}', 1)).toEqual([null])
  })

  it('stays inside the cost every attempt is charged at', () => {
    expect(departmentCallFitsCeilingBound()).toBe(true)
    expect(IMPORT_DEPARTMENT_BATCH * IMPORT_DEPARTMENT_CALLS_PER_READ).toBe(AI_DEPARTMENT_MAX_ITEMS)
  })
})

describe('variant photos', () => {
  it('links products.json images to their variants', () => {
    const body = {
      products: [
        {
          id: 1,
          title: 'Kente Tee',
          handle: 'kente-tee',
          body_html: '',
          product_type: 'Shirts',
          tags: [],
          options: [{ name: 'Color', values: ['Gold', 'Green'] }],
          variants: [
            { id: 11, title: 'Gold', option1: 'Gold', price: '30.00', sku: 'G', requires_shipping: true },
            { id: 12, title: 'Green', option1: 'Green', price: '30.00', sku: 'N', requires_shipping: true },
          ],
          images: [
            { src: 'https://cdn.shopify.com/a.jpg', alt: null, position: 1, variant_ids: [] },
            { src: 'https://cdn.shopify.com/b.jpg', alt: 'Green', position: 2, variant_ids: [12] },
          ],
        },
      ],
    }
    const [p] = parseProductsJson(body, 'https://store.example') ?? []
    expect(p?.images.map((i) => i.variantIds.length)).toEqual([0, 1])
    const green = p!.variants.find((v) => v.option1 === 'Green')
    expect(p!.images[1]!.variantIds).toEqual([green!.externalId])
    expect(importedProductSchema.safeParse(p).success).toBe(true)
  })

  it('links a CSV Variant Image and merges it with the same Image Src', () => {
    const head =
      'Handle,Title,Body (HTML),Vendor,Product Category,Type,Tags,Published,Option1 Name,Option1 Value,Variant SKU,Variant Inventory Qty,Variant Price,Variant Requires Shipping,Image Src,Image Position,Image Alt Text,Variant Image,Status'
    const csv = [
      head,
      'tee,Kente Tee,,Pepper,Apparel & Accessories > Clothing > Shirts & Tops,,,true,Color,Gold,G,3,30.00,true,https://cdn.shopify.com/a.jpg,1,Front,https://cdn.shopify.com/a.jpg,active',
      'tee,,,,,,,,,Green,N,3,30.00,true,https://cdn.shopify.com/b.jpg,2,,https://cdn.shopify.com/b.jpg,',
    ].join('\n')
    const result = parseShopifyCsv(csv)
    if (!('products' in result)) throw new Error('csv did not parse')
    const [p] = result.products
    expect(p?.category).toBe('Apparel & Accessories > Clothing > Shirts & Tops')
    expect(p?.images.map((i) => i.src)).toEqual(['https://cdn.shopify.com/a.jpg', 'https://cdn.shopify.com/b.jpg'])
    expect(p?.images.every((i) => i.variantIds.length === 1)).toBe(true)
    expect(p?.images[0]!.alt).toBe('Front')
  })
})

describe('suggestSlots', () => {
  const photo = (over: Partial<SlotCandidate> = {}): SlotCandidate => ({ alt: null, linked: false, plain: false, ai: false, ...over })

  it('suggests the first photo as Main, then variant photos, then plain ones', () => {
    expect(suggestSlots([photo(), photo({ plain: true }), photo(), photo({ linked: true })])).toEqual(['main', 'real', null, 'real'])
    expect(suggestSlots([photo(), photo({ plain: true }), photo({ plain: true }), photo({ plain: true })])).toEqual([
      'main',
      'real',
      'real',
      null,
    ])
  })

  it('skips lifestyle, model and chart shots, and anything the AI check tagged', () => {
    expect(altSaysNotTheItem('Model wearing the tee')).toBe(true)
    expect(altSaysNotTheItem('Size chart')).toBe(true)
    expect(altSaysNotTheItem('Gold tee, front')).toBe(false)
    expect(suggestSlots([photo({ alt: 'Lifestyle shot' }), photo({ ai: true }), photo(), photo({ plain: true, ai: true })])).toEqual([
      null,
      null,
      'main',
      null,
    ])
  })

  it('suggests nothing when no photo qualifies', () => {
    expect(suggestSlots([photo({ ai: true }), photo({ alt: 'infographic' })])).toEqual([null, null])
    expect(suggestSlots([])).toEqual([])
  })
})

describe('isPlainBackground', () => {
  const canvas = (fill: { r: number; g: number; b: number }) =>
    sharp({ create: { width: 400, height: 400, channels: 3, background: fill } })

  it('says yes to an item on white or one flat colour', async () => {
    const item = await sharp({ create: { width: 200, height: 200, channels: 3, background: { r: 120, g: 40, b: 20 } } }).png().toBuffer()
    const onWhite = await canvas({ r: 255, g: 255, b: 255 }).composite([{ input: item, left: 100, top: 100 }]).jpeg().toBuffer()
    const onGrey = await canvas({ r: 200, g: 200, b: 205 }).composite([{ input: item, left: 100, top: 100 }]).png().toBuffer()
    expect(await isPlainBackground(onWhite)).toBe(true)
    expect(await isPlainBackground(onGrey)).toBe(true)
  })

  it('says no to a busy photo, and to bytes it cannot read', async () => {
    // A room behind the item: big patches of different light, as a lifestyle shot has.
    const scene = Buffer.alloc(400 * 400 * 3)
    for (let y = 0; y < 400; y++) {
      for (let x = 0; x < 400; x++) {
        const at = (y * 400 + x) * 3
        const patch = (Math.floor(x / 50) * 37 + Math.floor(y / 50) * 91) % 255
        scene[at] = patch
        scene[at + 1] = (patch * 3) % 255
        scene[at + 2] = 255 - patch
      }
    }
    const busy = await sharp(scene, { raw: { width: 400, height: 400, channels: 3 } }).png().toBuffer()
    expect(await isPlainBackground(busy)).toBe(false)
    expect(await isPlainBackground(Buffer.from('not an image'))).toBe(false)
  })
})
