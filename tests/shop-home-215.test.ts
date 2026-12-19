// Ticket 215: the Shop home. The working list (kept on this device, 30 lines),
// what a card says (a directory item only ever shows a range), the row
// ranking, the department bar, the flag gating and the copy rules.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn(), createServiceClient: vi.fn() }))

import { activeDepartment } from '@/components/marketplace/home/DepartmentBar'
import { AT_STORES_ROW, LOAD_ERROR, SHOPS_ROW } from '@/components/marketplace/home/copy'
import { CUE_AI_NOTE, listCountLine } from '@/components/marketplace/home/ShopListCard'
import { itemCountLabel } from '@/components/marketplace/home/ShopTileCard'
import { ALL_DEPARTMENTS, DEPARTMENT_LABELS } from '@/lib/marketplace/departments'
import { rankFeatured, shopsByItemCount, unitsSold } from '@/lib/marketplace/shopHome'
import {
  departmentHref,
  howLine,
  madeByLine,
  productHref,
  sellerHow,
  storeRangeLine,
  type HowYouGetIt,
} from '@/lib/marketplace/shopItem'
import {
  LIST_MATCHING_READY,
  WORKING_LIST_KEY,
  WORKING_LIST_MAX_LINES,
  addToWorkingList,
  clearWorkingList,
  countListLines,
  parseListText,
  readWorkingList,
  removeFromWorkingList,
  resetWorkingListForTests,
  writeWorkingList,
} from '@/lib/marketplace/workingList'

const root = path.resolve(__dirname, '..')
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8')
/** Source with comments removed, so the checks look at code and copy. */
const code = (p: string) =>
  read(p)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1')

const HOME_FILES = [
  'app/(public)/marketplace/(index)/page.tsx',
  'app/(public)/marketplace/(index)/loading.tsx',
  'app/(public)/marketplace/(index)/error.tsx',
  'app/(public)/marketplace/layout.tsx',
  'components/marketplace/home/copy.ts',
  'components/marketplace/home/DepartmentBar.tsx',
  'components/marketplace/home/FoundSideList.tsx',
  'components/marketplace/home/FoundThisWeek.tsx',
  'components/marketplace/home/KeepShopping.tsx',
  'components/marketplace/home/ShopItemCard.tsx',
  'components/marketplace/home/ShopListCard.tsx',
  'components/marketplace/home/ShopRow.tsx',
  'components/marketplace/home/ShopTileCard.tsx',
  'lib/marketplace/shopItem.ts',
]

// ─── Working list ────────────────────────────────────────────────────────────

describe('parsing a typed or pasted list', () => {
  it('splits on new lines, commas and semicolons, and tidies bullets', () => {
    expect(parseListText('eggs, hot sauce\n- ground turkey\n2. shea butter; [x] a birthday card')).toEqual([
      'eggs',
      'hot sauce',
      'ground turkey',
      'shea butter',
      'a birthday card',
    ])
  })

  it('drops blanks and repeats, ignoring case', () => {
    expect(parseListText('Eggs\n\neggs\n  EGGS  \nrice')).toEqual(['Eggs', 'rice'])
  })

  it('keeps the first 30 lines', () => {
    const text = Array.from({ length: 45 }, (_, i) => `item ${i + 1}`).join('\n')
    const lines = parseListText(text)
    expect(lines).toHaveLength(WORKING_LIST_MAX_LINES)
    expect(lines.at(-1)).toBe('item 30')
    expect(countListLines(text)).toBe(45)
  })
})

describe('the working list on this device', () => {
  let store: Map<string, string>

  const stubStorage = (failing = false) => {
    store = new Map()
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          if (failing) throw new Error('QuotaExceededError')
          store.set(k, v)
        },
        removeItem: (k: string) => store.delete(k),
      },
      addEventListener: () => {},
      removeEventListener: () => {},
    })
  }

  beforeEach(() => {
    resetWorkingListForTests()
    stubStorage()
  })
  afterEach(() => vi.unstubAllGlobals())

  it('survives a reload', () => {
    writeWorkingList(['eggs', 'grits'])
    expect(JSON.parse(store.get(WORKING_LIST_KEY)!)).toEqual({ v: 1, lines: ['eggs', 'grits'] })
    resetWorkingListForTests() // a new page load: the cache is gone, the device keeps it
    expect(readWorkingList()).toEqual(['eggs', 'grits'])
  })

  it('adds one item, and says when it is there already or the list is full', () => {
    expect(addToWorkingList('eggs')).toBe('added')
    expect(addToWorkingList('EGGS')).toBe('already')
    expect(addToWorkingList('   ')).toBe('empty')
    writeWorkingList(Array.from({ length: 30 }, (_, i) => `item ${i}`))
    expect(addToWorkingList('one more')).toBe('full')
    expect(readWorkingList()).toHaveLength(30)
  })

  it('removes and clears, and an empty list leaves nothing on the device', () => {
    writeWorkingList(['eggs', 'grits'])
    removeFromWorkingList('EGGS')
    expect(readWorkingList()).toEqual(['grits'])
    clearWorkingList()
    expect(readWorkingList()).toEqual([])
    expect(store.has(WORKING_LIST_KEY)).toBe(false)
  })

  it('ignores a stored value it cannot read', () => {
    store.set(WORKING_LIST_KEY, '{not json')
    expect(readWorkingList()).toEqual([])
    resetWorkingListForTests()
    store.set(WORKING_LIST_KEY, JSON.stringify({ v: 1, lines: ['eggs', 7, null, 'grits'] }))
    expect(readWorkingList()).toEqual(['eggs', 'grits'])
  })

  it('keeps the list for this page when the device will not store it', () => {
    resetWorkingListForTests()
    stubStorage(true)
    expect(() => writeWorkingList(['eggs'])).not.toThrow()
    expect(readWorkingList()).toEqual(['eggs'])
  })

  it('is empty on the server', () => {
    vi.unstubAllGlobals()
    resetWorkingListForTests()
    expect(readWorkingList()).toEqual([])
  })

  it('counts lines in words', () => {
    expect(listCountLine(0)).toBe('Your list stays on this device.')
    expect(listCountLine(1)).toBe('1 of 30 line saved on this device.')
    expect(listCountLine(3)).toBe('3 of 30 lines saved on this device.')
  })
})

// ─── Cards ───────────────────────────────────────────────────────────────────

describe('what a card says', () => {
  it('words each way to get an item', () => {
    expect(howLine({ kind: 'ships', cents: 900 })).toBe('Ships to you · $9.00')
    expect(howLine({ kind: 'pickup', cents: 1250 })).toBe('Pickup at the shop · $12.50')
    expect(howLine({ kind: 'download', cents: 500 })).toBe('Instant download · $5.00')
    expect(howLine({ kind: 'stores', lowCents: 600, highCents: 800 })).toBe('$6 to $8 at stores')
    expect(howLine({ kind: 'near', miles: 0.8 })).toMatch(/^Near you · /)
  })

  it('never shows a directory item at a single price', () => {
    const ranges: HowYouGetIt[] = [
      { kind: 'stores', lowCents: 600, highCents: 800 },
      { kind: 'stores', lowCents: 650, highCents: 650 },
      { kind: 'stores', lowCents: 900, highCents: 400 },
    ]
    for (const how of ranges) {
      const line = howLine(how)
      expect(line).toMatch(/at stores$/)
      expect(line).not.toMatch(/^\$\d+(\.\d\d)? at stores$/)
    }
    expect(storeRangeLine(650, 650)).toBe('About $6.50 at stores')
    expect(storeRangeLine(900, 400)).toBe('$4 to $9 at stores')
  })

  it('picks the seller line from the purchasable columns', () => {
    expect(sellerHow({ shipping_options: 'shipping', min_price_cents: 900 })).toEqual({ kind: 'ships', cents: 900 })
    expect(sellerHow({ shipping_options: 'both', min_price_cents: 900 })).toEqual({ kind: 'ships', cents: 900 })
    expect(sellerHow({ shipping_options: 'pickup', min_price_cents: 900 })).toEqual({ kind: 'pickup', cents: 900 })
    expect(sellerHow({ product_kind: 'digital', shipping_options: 'none', min_price_cents: 900 })).toEqual({
      kind: 'download',
      cents: 900,
    })
  })

  it('says who made it and where cards go', () => {
    expect(madeByLine('Brand B', 'Atlanta')).toBe('Made by Brand B · Atlanta')
    expect(madeByLine('Brand B', null)).toBe('Made by Brand B')
    expect(productHref('hot sauce')).toBe('/marketplace/products/hot%20sauce')
    expect(departmentHref('grocery_pantry')).toBe('/marketplace/d/grocery_pantry')
    expect(departmentHref('services')).toBe('/marketplace/services')
    expect(itemCountLabel(1)).toBe('1 Item')
    expect(itemCountLabel(12)).toBe('12 Items')
  })

  it('has no Black-owned badge and no Add to Cart on a card', () => {
    const card = code('components/marketplace/home/ShopItemCard.tsx')
    expect(card).not.toMatch(/black-owned/i)
    expect(card).not.toMatch(/add to cart/i)
    expect(card).not.toMatch(/badge/i)
    expect(card).toContain('productHref(item.slug)')
    expect(card).toContain('tabular-nums')
  })
})

// ─── Rows ────────────────────────────────────────────────────────────────────

describe('the featured row', () => {
  const items = [
    { id: 'a', createdAt: '2026-12-01' },
    { id: 'b', createdAt: '2026-12-05' },
    { id: 'c', createdAt: '2026-12-03' },
    { id: 'd', createdAt: '2026-12-04' },
    { id: 'e', createdAt: '2026-12-02' },
    { id: 'f', createdAt: '2026-12-06' },
  ]

  it('is "New in" and newest first until something sells', () => {
    const r = rankFeatured(items, new Map(), 'Grocery & Pantry')
    expect(r.title).toBe('New in Grocery & Pantry')
    expect(r.items.map((i) => i.id)).toEqual(['f', 'b', 'd', 'c', 'e'])
  })

  it('is "Best Sellers" with most units sold first once anything sells', () => {
    const sold = unitsSold([
      { product_id: 'a', quantity: 2 },
      { product_id: 'c', quantity: 1 },
      { product_id: 'a', quantity: 1 },
      { product_id: null, quantity: 9 },
    ])
    expect(sold.get('a')).toBe(3)
    const r = rankFeatured(items, sold, 'Grocery & Pantry')
    expect(r.title).toBe('Best Sellers in Grocery & Pantry')
    expect(r.items.map((i) => i.id)).toEqual(['a', 'c', 'f', 'b', 'd'])
  })

  it('ranks shops by items for sale', () => {
    const rows = [{ listing_id: 'x' }, { listing_id: 'y' }, { listing_id: 'y' }, { listing_id: null }, { listing_id: 'z' }]
    expect(shopsByItemCount(rows, 2)).toEqual([
      ['y', 2],
      ['x', 1],
    ])
  })
})

describe('the department bar', () => {
  it('lists the departments in the ticket order', () => {
    expect(ALL_DEPARTMENTS.map((d) => DEPARTMENT_LABELS[d])).toEqual([
      'Grocery & Pantry',
      'Produce, Meat & Seafood',
      'Beauty & Hair',
      'Clothing & Shoes',
      'Home & Kitchen',
      'Kids & Baby',
      'Health & Wellness',
      'Services',
    ])
  })

  it('knows the department a path is in', () => {
    expect(activeDepartment('/marketplace/d/beauty_hair')).toBe('beauty_hair')
    expect(activeDepartment('/marketplace/d/beauty_hair/oils')).toBe('beauty_hair')
    expect(activeDepartment('/marketplace/services')).toBe('services')
    expect(activeDepartment('/marketplace/services/braids')).toBe('services')
    expect(activeDepartment('/marketplace/d/not_a_department')).toBeNull()
    expect(activeDepartment('/marketplace')).toBeNull()
    expect(activeDepartment(null)).toBeNull()
  })

  it('scrolls sideways with no scrollbar and marks the current department', () => {
    const bar = code('components/marketplace/home/DepartmentBar.tsx')
    expect(bar).toContain('overflow-x-auto')
    expect(bar).toContain('[scrollbar-width:none]')
    expect(bar).toContain('[&::-webkit-scrollbar]:hidden')
    expect(bar).toContain("aria-current={current ? 'page' : undefined}")
  })
})

// ─── Wiring and gating ───────────────────────────────────────────────────────

describe('the Shop home is behind FEATURE_MARKETPLACE_OPEN', () => {
  it('keeps the old page, the loader and the bare layout while the flag is off', () => {
    expect(code('app/(public)/marketplace/(index)/page.tsx')).toContain(
      "if (!isFeatureEnabled('marketplaceOpen')) return <LegacyShopPage />"
    )
    expect(code('app/(public)/marketplace/(index)/loading.tsx')).toContain(
      "if (!isFeatureEnabled('marketplaceOpen')) return <PageLoader />"
    )
    expect(code('app/(public)/marketplace/layout.tsx')).toMatch(/isFeatureEnabled\('marketplaceOpen'\)/)
  })

  it('draws round 8b in order: list card, Found This Week, Keep Shopping, the rows, Makers by City last', () => {
    const page = code('app/(public)/marketplace/(index)/page.tsx')
    const order = [
      '<ShopListCard',
      '<FoundThisWeek',
      '<KeepShopping',
      'shop-row-featured',
      'shop-row-new',
      'shop-row-shops',
      'shop-row-stores',
      '<FindItNearYou',
      '<MakersByCity',
    ]
    const at = order.map((s) => page.indexOf(s))
    expect(at.every((i) => i > 0)).toBe(true)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
    expect(page).not.toMatch(/aside|bottom-0|fixed/)
  })

  it('shows Cue parts once list matching is built (218), still behind the AI flag', () => {
    expect(LIST_MATCHING_READY).toBe(true)
    expect(code('app/(public)/marketplace/(index)/page.tsx')).toContain(
      "isFeatureEnabled('aiAssistant') && LIST_MATCHING_READY"
    )
    const card = code('components/marketplace/home/ShopListCard.tsx')
    // Every Cue surface sits behind cueReady and carries the AI note.
    expect(card.match(/\{cueReady && /g)?.length).toBe(3)
    expect(card).toContain('{CUE_AI_NOTE}')
    expect(card).toContain('GoldBrandMark')
    expect(card).not.toMatch(/sparkle/i)
  })

  it('hides an empty row and shows the load error with Try Again', () => {
    expect(code('components/marketplace/home/ShopRow.tsx')).toContain('if (count === 0) return null')
    const err = code('app/(public)/marketplace/(index)/error.tsx')
    expect(err).toContain('LOAD_ERROR.title')
    expect(err).toContain('retry()')
    expect(LOAD_ERROR.title).toBe("We Couldn't Load This Just Now")
  })

  it('puts an amber focus ring on every control', () => {
    // page.tsx is left out: its new home has no controls of its own, and the
    // legacy page under the flag keeps its old styling.
    for (const f of HOME_FILES.filter((f) => f.endsWith('.tsx') && !f.endsWith('(index)/page.tsx'))) {
      const src = code(f)
      // Every Link, button and textarea className carries the amber outline (or
      // the card's has-[a:focus-visible] ring around a stretched link).
      const tags = src.match(/<(Link|button|textarea)\b(?:=>|[^>])*>/g) ?? []
      for (const tag of tags) {
        const ok = /outline-amber|outline-gold|focusRing|lineLink|focus-visible:outline-none/.test(tag)
        expect(ok, `${f}: ${tag.slice(0, 80)}`).toBe(true)
      }
    }
    expect(code('components/marketplace/home/ShopItemCard.tsx')).toContain('has-[a:focus-visible]:outline-amber')
    expect(code('components/marketplace/home/ShopTileCard.tsx')).toContain('has-[a:focus-visible]:outline-amber')
  })
})

// ─── Copy ────────────────────────────────────────────────────────────────────

describe('copy rules', () => {
  const headings = [
    SHOPS_ROW.title,
    SHOPS_ROW.more,
    AT_STORES_ROW.title,
    LOAD_ERROR.title,
    LOAD_ERROR.retry,
  ]
  const SMALL = new Set(['a', 'an', 'and', 'at', 'in', 'of', 'on', 'or', 'the', 'to', 'with', '&'])

  it('puts headings and buttons in Title Case', () => {
    for (const h of headings) {
      for (const [i, word] of h.split(' ').entries()) {
        if (i > 0 && SMALL.has(word)) continue
        expect(word.charAt(0), `${h}: ${word}`).toBe(word.charAt(0).toUpperCase())
      }
    }
  })

  it('uses none of the banned words, em dashes or parentheses', () => {
    const copy = [
      ...Object.values(SHOPS_ROW),
      ...Object.values(AT_STORES_ROW),
      ...Object.values(LOAD_ERROR),
      CUE_AI_NOTE,
      listCountLine(0),
      listCountLine(3),
      howLine({ kind: 'ships', cents: 900 }),
      howLine({ kind: 'pickup', cents: 900 }),
      howLine({ kind: 'download', cents: 900 }),
      howLine({ kind: 'stores', lowCents: 600, highCents: 800 }),
    ]
    for (const line of copy) {
      expect(line, line).not.toMatch(/\b(verified|confirmed|all|every|only)\b|100%|Cue buys|[—()]/i)
    }
    for (const f of HOME_FILES) {
      expect(code(f), f).not.toMatch(/verified|Cue buys|—/i)
    }
  })

  it('says "to" in a range, never a dash', () => {
    expect(storeRangeLine(600, 800)).toContain(' to ')
    expect(storeRangeLine(600, 800)).not.toMatch(/[-–—]/)
  })
})
