// Ticket 360 (Shop round 2, 2f): the Shopify adapter. Sample files live in
// tests/fixtures/shopify/.

import fs from 'node:fs'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { isBlockedAddress } from '@/lib/import/address-policy'
import { fetchWithPolicy, SafeFetchError, type SafeFetchPolicy } from '@/lib/import/safe-fetch'
import {
  cleanHtml,
  countLine,
  csvRows,
  CSV_NOT_SHOPIFY,
  draftFields,
  draftVariants,
  importedProductSchema,
  importStockProblem,
  IMPORT_STOCK_PROBLEM,
  isShopifyCdn,
  matchProductType,
  normaliseStoreUrl,
  parseProductsJson,
  parseShopifyCsv,
  priceToCents,
  productsJsonUrl,
  redirectAllowed,
  sameStore,
} from '@/lib/marketplace/import/shopify'
import type { ImportedProduct } from '@/lib/marketplace/import/types'

const fixture = (name: string) => fs.readFileSync(path.join(__dirname, 'fixtures/shopify', name), 'utf8')

function fromJson(): ImportedProduct[] {
  const out = parseProductsJson(JSON.parse(fixture('products.json')), 'https://pepperhouse.com')
  if (!out) throw new Error('fixture did not parse')
  return out
}

function fromCsv(): ImportedProduct[] {
  const out = parseShopifyCsv(fixture('export.csv'))
  if ('error' in out) throw new Error(out.error)
  return out.products
}

const byHandle = (list: ImportedProduct[], handle: string) => {
  const p = list.find((x) => x.handle === handle)
  if (!p) throw new Error(`no ${handle}`)
  return p
}

describe('parseProductsJson', () => {
  it('reads a one-size product with cleaned text, CDN photos in order and a sale price', () => {
    const p = byHandle(fromJson(), 'sweet-heat-hot-sauce')
    expect(p.name).toBe('Sweet Heat Hot Sauce')
    expect(p.description).toBe('Small-batch hot sauce & honey.\n\n• 5 oz bottle\n• Made in Atlanta')
    expect(p.options).toEqual([])
    expect(p.variants).toHaveLength(1)
    expect(p.variants[0]).toMatchObject({ option1: null, priceCents: 1200, compareAtCents: 1500, sku: 'SH-5', externalId: '9001' })
    expect(p.images.map((i) => i.src)).toEqual([
      'https://cdn.shopify.com/s/files/1/sauce-front.jpg',
      'https://cdn.shopify.com/s/files/1/sauce-back.jpg',
    ])
    expect(p.images[0]!.alt).toBe('Front of the bottle')
    expect(p.tags).toEqual(['hot sauce', 'gift'])
    expect(p.kind).toBe('physical')
    expect(p.sourceUrl).toBe('https://pepperhouse.com/products/sweet-heat-hot-sauce')
    expect(p.look).toEqual([])
  })

  it('keeps 2 options of 3, drops the duplicates that leaves and flags it', () => {
    const p = byHandle(fromJson(), 'kente-tee')
    expect(p.options).toEqual([
      { name: 'Size', values: ['S', 'M'] },
      { name: 'Color', values: ['Gold', 'Black'] },
    ])
    expect(p.variants.map((v) => `${v.option1}/${v.option2}`)).toEqual(['S/Gold', 'M/Black'])
    expect(p.look).toContain('third_option')
    expect(p.tags).toEqual(['tee', 'cotton'])
  })

  it('reads a download with no price and no photo as a digital draft that needs a look', () => {
    const p = byHandle(fromJson(), 'budget-planner')
    expect(p.kind).toBe('digital')
    expect(p.variants[0]!.priceCents).toBeNull()
    expect(p.look.sort()).toEqual(['no_photo', 'no_price'])
  })

  it('refuses a body that is not a catalog', () => {
    expect(parseProductsJson('<html>password</html>', null)).toBeNull()
    expect(parseProductsJson({ errors: 'Not Found' }, null)).toBeNull()
  })
})

describe('parseShopifyCsv', () => {
  it('groups rows by Handle, with variants, stock and photos from the later rows', () => {
    const p = byHandle(fromCsv(), 'shea-butter')
    expect(p.name).toBe('Whipped Shea Butter')
    expect(p.description).toBe('Rich, whipped "raw" shea.\n\nLine two.')
    expect(p.options).toEqual([{ name: 'Size', values: ['4 oz', '8 oz'] }])
    expect(p.variants.map((v) => [v.option1, v.priceCents, v.quantity, v.sku])).toEqual([
      ['4 oz', 1800, 12, 'SB-4'],
      ['8 oz', 2800, 0, 'SB-8'],
    ])
    expect(p.images).toHaveLength(3)
    expect(p.images[0]!.alt).toBe('Jar of shea')
    expect(p.hiddenInStore).toBe(false)
    expect(p.sourceUrl).toBeNull()
  })

  it('marks a store draft hidden and a product with no photo for a look', () => {
    const p = byHandle(fromCsv(), 'wall-print')
    expect(p.hiddenInStore).toBe(true)
    expect(p.options).toEqual([])
    expect(p.variants[0]!.priceCents).toBe(2500)
    expect(p.variants[0]!.quantity).toBeNull()
    expect(p.look).toEqual(['no_photo'])
  })

  it('reads a product that needs no shipping as digital', () => {
    expect(byHandle(fromCsv(), 'recipe-ebook').kind).toBe('digital')
  })

  it('refuses a file that is not a Shopify export', () => {
    expect(parseShopifyCsv('name,price\nmug,10')).toEqual({ error: CSV_NOT_SHOPIFY })
  })

  it('splits quoted fields with commas, quotes and line breaks', () => {
    expect(csvRows('﻿a,"b, c","d ""e""\nf"\r\n1,2,3\n')).toEqual([
      ['a', 'b, c', 'd "e"\nf'],
      ['1', '2', '3'],
    ])
  })
})

describe('text and numbers', () => {
  it('cleans HTML into plain text and never keeps a tag', () => {
    expect(cleanHtml('<h2>Hi</h2><p>One&nbsp;two &#8212; <em>three</em></p><style>p{}</style>')).toBe('Hi\n\nOne two — three')
    expect(cleanHtml('<img src=x onerror=alert(1)>Safe')).toBe('Safe')
    expect(cleanHtml(null)).toBe('')
  })

  it('reads prices to cents and refuses 0', () => {
    expect(priceToCents('12.5')).toBe(1250)
    expect(priceToCents('$1,200.00')).toBe(120000)
    expect(priceToCents('0.00')).toBeNull()
    expect(priceToCents('free')).toBeNull()
  })

  it('maps a type only on an exact match outside the fresh department', () => {
    expect(matchProductType('sauces & condiments')).toEqual({ department: 'grocery_pantry', productType: 'Sauces & Condiments' })
    expect(matchProductType('Shirts')).toBeNull()
    expect(matchProductType('Produce')).toBeNull()
  })

  it('counts what needs a look', () => {
    expect(countLine(fromJson())).toBe('3 Products Found · 2 Need a Look')
    expect(countLine(fromJson().slice(0, 1))).toBe('1 Product Found')
  })
})

describe('store link guard', () => {
  it('reads a pasted address as an https origin', () => {
    expect(normaliseStoreUrl('Shop.Example.com/collections/all')).toEqual({ ok: true, origin: 'https://shop.example.com', host: 'shop.example.com' })
    expect(normaliseStoreUrl('http://mystore.myshopify.com')).toMatchObject({ ok: true, origin: 'https://mystore.myshopify.com' })
    expect(productsJsonUrl('https://a.com', 2)).toBe('https://a.com/products.json?limit=250&page=2')
  })

  it('refuses IP addresses, local names, ports, logins and other schemes', () => {
    for (const bad of ['http://127.0.0.1', '10.0.0.5', 'localhost', 'printer.local', 'https://a.com:8443', 'https://u:p@a.com', 'ftp://a.com', 'file:///etc/passwd', '']) {
      expect(normaliseStoreUrl(bad).ok, bad).toBe(false)
    }
  })

  it('follows redirects only within the store', () => {
    expect(redirectAllowed('shop.com', 'www.shop.com', 'shop.com')).toBe(true)
    expect(redirectAllowed('shop.com', 'shop.myshopify.com', 'shop.com')).toBe(true)
    expect(redirectAllowed('shop.myshopify.com', 'shop.com', 'shop.myshopify.com')).toBe(true)
    expect(redirectAllowed('shop.com', 'elsewhere.com', 'shop.com')).toBe(false)
  })

  it('matches the store to the page website, www or not', () => {
    expect(sameStore(['www.shop.com'], 'https://shop.com/about')).toBe(true)
    expect(sameStore(['shop.myshopify.com', 'shop.com'], 'shop.com')).toBe(true)
    expect(sameStore(['other.com'], 'https://shop.com')).toBe(false)
    expect(sameStore(['shop.com'], null)).toBe(false)
  })

  it('takes photos from the Shopify CDN and nowhere else', () => {
    expect(isShopifyCdn('https://cdn.shopify.com/s/files/1/a.jpg?v=2')).toBe(true)
    expect(isShopifyCdn('http://cdn.shopify.com/a.jpg')).toBe(false)
    expect(isShopifyCdn('https://cdn.shopify.com.evil.com/a.jpg')).toBe(false)
    expect(isShopifyCdn('https://169.254.169.254/a.jpg')).toBe(false)
  })
})

describe('what the server accepts and writes', () => {
  it('accepts parsed products and refuses an image off the CDN', () => {
    for (const p of [...fromJson(), ...fromCsv()]) expect(importedProductSchema.safeParse(p).success, p.handle).toBe(true)
    const p = fromJson()[0]!
    const tampered = { ...p, images: [{ src: 'https://10.0.0.5/x.jpg', alt: null }] }
    expect(importedProductSchema.safeParse(tampered).success).toBe(false)
  })

  it('writes a draft with the lowest price, the sale price and tracked stock', () => {
    const shea = byHandle(fromCsv(), 'shea-butter')
    expect(draftFields(shea)).toMatchObject({
      department: 'beauty_hair',
      product_type: 'Skin & Body',
      price_cents: 1800,
      product_kind: 'physical',
      shipping_options: 'shipping',
    })
    expect(draftVariants(shea)).toEqual([
      expect.objectContaining({ option1_name: 'Size', option1_value: '4 oz', option2_name: null, stock_mode: 'tracked', quantity: 12, external_id: '4 oz', position: 0 }),
      expect.objectContaining({ option1_value: '8 oz', quantity: 0, position: 1 }),
    ])
    const sauce = byHandle(fromJson(), 'sweet-heat-hot-sauce')
    expect(draftFields(sauce)).toMatchObject({ price_cents: 1200, compare_at_price_cents: 1500, department: 'grocery_pantry' })
    expect(draftVariants(sauce)[0]).toMatchObject({ option1_name: null, option1_value: null, quantity: 0 })
  })

  it('asks for stock before an imported product goes for review', () => {
    const none = [{ is_active: true, stock_mode: 'tracked', quantity: 0 }]
    expect(importStockProblem('shopify', 'physical', none)).toBe(IMPORT_STOCK_PROBLEM)
    expect(importStockProblem('shopify', 'physical', [...none, { is_active: true, stock_mode: 'tracked', quantity: 3 }])).toBeNull()
    expect(importStockProblem('shopify', 'physical', [{ is_active: true, stock_mode: 'unlimited', quantity: 0 }])).toBeNull()
    expect(importStockProblem('native', 'physical', none)).toBeNull()
    expect(importStockProblem('shopify', 'digital', none)).toBeNull()
  })
})

describe('safeFetch redirect hook', () => {
  let server: http.Server
  let base = ''
  const policy: SafeFetchPolicy = {
    isBlocked: (address) => address !== '127.0.0.1' && isBlockedAddress(address),
    allowedPorts: null,
  }

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      if (req.url === '/hop') {
        res.writeHead(302, { location: '/ok' })
        res.end()
      } else {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end('{"products":[]}')
      }
    })
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  })
  afterAll(() => new Promise<void>((r) => server.close(() => r())))

  it('stops at a redirect the hook refuses', async () => {
    const err = await fetchWithPolicy(`${base}/hop`, { allowRedirect: () => false }, policy).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(SafeFetchError)
    expect((err as SafeFetchError).code).toBe('blocked_address')
  })

  it('follows a redirect the hook allows', async () => {
    const res = await fetchWithPolicy(`${base}/hop`, { allowRedirect: () => true }, policy)
    expect(res.url).toBe(`${base}/ok`)
  })
})
