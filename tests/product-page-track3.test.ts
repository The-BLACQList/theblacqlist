// Track 3c (founder pick "mix of b and c", 2026-12-15): the product page's
// "Ships by" line, breadcrumb, gallery viewer, and the More From and You May
// Also Like rows.

import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

import { HERO_COPY, PAGE_COPY } from '@/components/marketplace/product/copy'
import { shipsByDate, shipsByLine, shortDate, zonedToday } from '@/lib/marketplace/shipsBy'
import { directoryItem } from '@/lib/marketplace/shopItem'

const root = path.resolve(__dirname, '..')
const code = (p: string) =>
  fs
    .readFileSync(path.join(root, p), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1')

const BANNED = /\b(verified|confirmed|all|every|only)\b|100%|[—()]/i
const SMALL = new Set(['a', 'an', 'and', 'at', 'by', 'for', 'in', 'of', 'on', 'or', 'the', 'to', 'with', '&'])

function expectTitleCase(h: string) {
  for (const [i, word] of h.split(' ').entries()) {
    if (i > 0 && SMALL.has(word)) continue
    expect(word.charAt(0), `${h}: ${word}`).toBe(word.charAt(0).toUpperCase())
  }
}

// Noon Eastern on a Wednesday: 2026-12-16T17:00:00Z.
const WED_NOON = new Date('2026-12-16T17:00:00Z')

describe('Ships by', () => {
  it('counts working days and skips the weekend', () => {
    expect(shortDate(shipsByDate(WED_NOON, 0))).toBe('Wed, Dec 16')
    expect(shortDate(shipsByDate(WED_NOON, 2))).toBe('Fri, Dec 18')
    expect(shortDate(shipsByDate(WED_NOON, 3))).toBe('Mon, Dec 21')
    expect(shortDate(shipsByDate(WED_NOON, 5))).toBe('Wed, Dec 23')
  })

  it('starts from Monday when ordered on a weekend', () => {
    const sat = new Date('2026-12-19T15:00:00Z')
    expect(shortDate(shipsByDate(sat, 0))).toBe('Mon, Dec 21')
    expect(shortDate(shipsByDate(sat, 1))).toBe('Tue, Dec 22')
  })

  it('uses the US Eastern calendar, not the server clock', () => {
    // 11pm Eastern on Friday is already Saturday in UTC.
    const friLate = new Date('2026-12-19T04:00:00Z')
    expect(shortDate(zonedToday(friLate))).toBe('Fri, Dec 18')
    expect(shortDate(shipsByDate(friLate, 1))).toBe('Mon, Dec 21')
  })

  it('crosses the month and the year', () => {
    expect(shortDate(shipsByDate(new Date('2026-12-30T17:00:00Z'), 3))).toBe('Mon, Jan 4')
  })

  it('treats a bad day count as zero', () => {
    expect(shortDate(shipsByDate(WED_NOON, -2))).toBe('Wed, Dec 16')
    expect(shortDate(shipsByDate(WED_NOON, 1.9))).toBe('Thu, Dec 17')
  })

  it('promises the ship date, never the arrival', () => {
    expect(shipsByLine(WED_NOON, 2)).toBe('Ships by Fri, Dec 18')
    expect(shipsByLine(WED_NOON, 2)).not.toMatch(/arriv/i)
  })
})

describe('directory cards on the product page', () => {
  it('words a directory item as at stores, with the brand and city', () => {
    const item = directoryItem(
      {
        id: 'd1',
        name: 'Hot Sauce',
        global_slug: 'hot-sauce',
        department: 'grocery_pantry',
        image_path: null,
        price_low_cents: 599,
        price_high_cents: 799,
        created_at: '2026-12-01T00:00:00Z',
        directory_brands: { name: 'Kola Foods', city: 'Atlanta' },
      },
      null
    )
    expect(item.kind).toBe('directory')
    expect(item.slug).toBe('hot-sauce')
    expect(item.brand).toBe('Kola Foods')
    expect(item.how).toEqual({ kind: 'stores', lowCents: 599, highCents: 799 })
    expect(item.city).toBe('Atlanta')
  })
})

describe('product page wiring', () => {
  const page = code('app/(public)/marketplace/products/[slug]/page.tsx')
  const loader = code('lib/marketplace/productPage.ts')
  const gallery = code('components/marketplace/product/Gallery.tsx')
  const buy = code('components/marketplace/product/BuyBox.tsx')

  it('works out Ships by on the server and hands it to the buy box', () => {
    expect(page).toContain('shipsByLine(new Date(), product.shipping.processing_days_max)')
    expect(page).toContain('shipsBy={shipsBy}')
    expect(buy).toContain('data-testid="ships-by"')
    expect(buy).not.toContain('shipsByLine')
  })

  it('leads with a breadcrumb using the shopper department names', () => {
    expect(page).toContain('<Breadcrumb department={product.department} name={product.name} />')
    expect(page).toContain('shopperDepartmentLabel(department)')
    expect(page).toContain('aria-current="page"')
    expect(page).not.toContain('grid-cols-[112px')
  })

  it('shows More From and You May Also Like under both kinds of item', () => {
    expect(page.match(/<ProductRows/g)).toHaveLength(2)
    expect(loader).toContain('loadMoreFromShop(db, base.shop, base.id)')
    expect(loader).toContain('loadMoreFromBrand(db, brand.slug, p.id)')
    expect(loader.match(/loadAlsoLike\(db,/g)).toHaveLength(2)
  })

  it('keeps You May Also Like to the same department and other shops', () => {
    expect(loader).toContain(".eq('department', department)")
    expect(loader).toContain("q.neq('listing_id', except.listingId)")
    expect(loader).toContain("q.neq('directory_brands.slug', except.brandSlug)")
    expect(loader).toContain('if (!isShopSelling()) return []')
  })

  it('never loses the page over You May Also Like', () => {
    expect(loader).toContain("console.error('[productPage] also like failed'")
  })

  it('swipes on a phone and opens a photo viewer', () => {
    expect(gallery).toContain('snap-x snap-mandatory')
    expect(gallery).toContain('role="dialog"')
    expect(gallery).toContain('aria-modal="true"')
    expect(gallery).toContain("e.key === 'Escape'")
    expect(gallery).toContain("e.key === 'ArrowRight'")
    expect(gallery).toContain('data-testid="product-gallery"')
    expect(gallery).toContain("matchMedia('(prefers-reduced-motion: reduce)')")
  })
})

describe('Track 3c copy rules', () => {
  it('puts headings, buttons and labels in Title Case', () => {
    for (const h of [
      PAGE_COPY.crumbs,
      PAGE_COPY.shop,
      PAGE_COPY.moreFromShop('Kola Foods'),
      PAGE_COPY.visitShop,
      PAGE_COPY.alsoLike,
      PAGE_COPY.seeDepartment,
      PAGE_COPY.about,
      HERO_COPY.openPhoto(1, 3),
      HERO_COPY.viewer,
      HERO_COPY.close,
      HERO_COPY.previous,
      HERO_COPY.next,
    ]) {
      expectTitleCase(h)
    }
  })

  it('uses none of the banned words, em dashes or parentheses', () => {
    for (const line of [
      ...Object.values(PAGE_COPY).map((v) => (typeof v === 'function' ? v('Kola Foods') : v)),
      HERO_COPY.openPhoto(2, 4),
      HERO_COPY.photoCount(2, 4),
      HERO_COPY.viewer,
      shipsByLine(WED_NOON, 3),
    ]) {
      expect(line, line).not.toMatch(BANNED)
    }
  })
})
