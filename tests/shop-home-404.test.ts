// Ticket 404: Shop home, Paste Your List and Found This Week. The weekly
// rotation, which shops can lead, the card line, Keep Shopping's order, the
// page parts and the copy rules.

import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

import { FOUND_ROW, KEEP_SHOPPING, LIST_CARD, NO_PHOTO } from '@/components/marketplace/home/copy'
import {
  canBeFound,
  foundLine,
  foundWeek,
  foundWeekStart,
  FOUND_LINE_MAX,
  FOUND_MAX,
  rotateShops,
} from '@/lib/marketplace/foundThisWeek'
import { keepShoppingKeys, KEEP_SHOPPING_SIZE } from '@/lib/marketplace/keepShopping'

const root = path.resolve(__dirname, '..')
const code = (p: string) =>
  fs
    .readFileSync(path.join(root, p), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1')

const shops = Array.from({ length: 9 }, (_, i) => ({ id: `shop-${i}` }))

describe('the Found This Week rotation', () => {
  it('starts each week on a Thursday, US Eastern', () => {
    // Thu Dec 17 2026, 00:30 Eastern = 05:30 UTC; Wed Dec 16, 23:30 Eastern.
    const thu = new Date('2026-12-17T05:30:00Z')
    const wedNight = new Date('2026-12-17T04:30:00Z')
    expect(foundWeek(thu)).toBe(foundWeek(wedNight) + 1)
    expect(foundWeekStart(thu)).toBe('Thu, Dec 17')
    expect(foundWeekStart(new Date('2026-12-23T20:00:00Z'))).toBe('Thu, Dec 17')
    expect(foundWeek(new Date('2026-12-23T20:00:00Z'))).toBe(foundWeek(thu))
  })

  it('keeps the same order all week and the same on every call', () => {
    const w = foundWeek(new Date('2026-12-18T12:00:00Z'))
    expect(rotateShops(shops, w)).toEqual(rotateShops([...shops].reverse(), w))
  })

  it('turns the order over the next week', () => {
    const w = foundWeek(new Date('2026-12-18T12:00:00Z'))
    const ids = (n: number) => rotateShops(shops, n).map((s) => s.id)
    expect(ids(w + 1)).not.toEqual(ids(w))
  })

  it('shows up to 6', () => {
    expect(rotateShops(shops, 1)).toHaveLength(FOUND_MAX)
    expect(rotateShops(shops.slice(0, 2), 1)).toHaveLength(2)
  })
})

describe('which shops can lead the Shop', () => {
  it('needs a banner or 3 product photos', () => {
    expect(canBeFound({ banner: true, photos: 0 })).toBe(true)
    expect(canBeFound({ banner: false, photos: 3 })).toBe(true)
    expect(canBeFound({ banner: false, photos: 2 })).toBe(false)
  })
})

describe('the card line', () => {
  it('takes the first sentence of About This Shop, else the tagline', () => {
    expect(foundLine('Small-batch hot sauce from Atlanta. Made weekly.', 'Hot sauce')).toBe('Small-batch hot sauce from Atlanta.')
    expect(foundLine('  ', 'Hot sauce, made weekly')).toBe('Hot sauce, made weekly')
    expect(foundLine(null, null)).toBeNull()
  })

  it('cuts a long line at a word', () => {
    const long = 'word '.repeat(60).trim()
    const line = foundLine(long, null)!
    expect(line.length).toBeLessThanOrEqual(FOUND_LINE_MAX)
    expect(line.endsWith('word…')).toBe(true)
  })
})

describe('Keep Shopping', () => {
  it('puts saved and ordered items newest first, each once, up to one row', () => {
    const rows = [
      { kind: 'seller' as const, id: 'a', at: '2026-12-01T00:00:00Z' },
      { kind: 'directory' as const, id: 'b', at: '2026-12-10T00:00:00Z' },
      { kind: 'seller' as const, id: 'a', at: '2026-12-12T00:00:00Z' },
      { kind: 'seller' as const, id: 'c', at: '2026-12-05T00:00:00Z' },
      ...Array.from({ length: 6 }, (_, i) => ({ kind: 'seller' as const, id: `old-${i}`, at: `2026-11-0${i + 1}T00:00:00Z` })),
    ]
    const keys = keepShoppingKeys(rows)
    expect(keys.slice(0, 3)).toEqual(['seller:a', 'directory:b', 'seller:c'])
    expect(keys).toHaveLength(KEEP_SHOPPING_SIZE)
  })

  it('is read in the browser once a session is present, never cached', () => {
    const row = code('components/marketplace/home/KeepShopping.tsx')
    expect(row).toContain('getSession()')
    expect(row).toContain('/api/marketplace/keep-shopping')
    const api = code('app/api/marketplace/keep-shopping/route.ts')
    expect(api).toContain("'private, no-store'")
    expect(api).toContain("isFeatureEnabled('marketplaceOpen')")
    expect(code('lib/marketplace/keepShoppingServer.ts')).toContain("['paid', 'partially_refunded']")
  })
})

describe('the page', () => {
  const page = code('app/(public)/marketplace/(index)/page.tsx')

  it('drops the dark band and the department tiles, and keeps an h1', () => {
    expect(page).not.toMatch(/FeaturedBand|ShopDepartmentTiles/)
    expect(page).toMatch(/<h1 className="sr-only">The BLACQList Shop<\/h1>/)
    expect(fs.existsSync(path.join(root, 'components/marketplace/home/FeaturedBand.tsx'))).toBe(false)
  })

  it('puts the carousel in 8 of 12 columns beside the side list, which goes full width alone', () => {
    expect(page).toContain("side.length > 0 ? 'lg:col-span-8' : 'lg:col-span-12'")
    expect(page).toContain("carousel ? 'lg:col-span-4' : 'lg:col-span-12'")
  })

  it('shows the side list on phones too, with the price on the first line, and drops a featured row it repeats', () => {
    const side = code('components/marketplace/home/FoundSideList.tsx')
    expect(side).toMatch(/justify-between[\s\S]*<h3[\s\S]*tabular-nums[\s\S]*brand, item\.city/)
    expect(page).toContain('const featuredRow = side.length === 0 || home.featured.items.length > SIDE_LIST_SIZE')
    expect(page).toContain('{featuredRow && (')
  })

  it('has no Try chips on the list card', () => {
    const card = code('components/marketplace/home/ShopListCard.tsx')
    expect(card).not.toMatch(/QUICK_STARTS|Try:/)
    expect(card).toContain('LIST_CARD.yourLists(savedLists)')
  })

  it('makes the carousel a labelled carousel with no autoplay and no motion when reduced', () => {
    const c = code('components/marketplace/home/FoundThisWeek.tsx')
    expect(c).toContain('aria-roledescription="carousel"')
    expect(c).toContain('aria-roledescription="slide"')
    expect(c).toContain('aria-label={label}')
    expect(c).toContain("behavior: reduce ? 'auto' : 'smooth'")
    expect(c).not.toMatch(/setInterval|autoplay/i)
    // aria-disabled keeps keyboard focus on Next at the last slide.
    expect(c).toContain('aria-disabled={!canGo}')
    expect(c).not.toMatch(/\sdisabled=\{/)
    // Gold only on the dark scrim; the scrim is at least 90% near-black under the words.
    expect(c).toContain('rgba(8,8,10,0.9)')
  })

  it('shows No Photo Yet with the first letter, never a grey box', () => {
    const card = code('components/marketplace/home/ShopItemCard.tsx')
    expect(card).toContain('{NO_PHOTO}')
    expect(card).toContain('item.name.trim().charAt(0).toUpperCase()')
    expect(card).not.toContain('<Package')
  })
})

describe('404 copy rules', () => {
  const SMALL = new Set(['a', 'an', 'and', 'at', 'in', 'of', 'on', 'or', 'the', 'to', 'with', '&', '·'])
  const headings = [
    LIST_CARD.title,
    LIST_CARD.titleNoCue,
    LIST_CARD.label,
    LIST_CARD.shop,
    LIST_CARD.yourLists(2),
    LIST_CARD.chat,
    FOUND_ROW.title,
    FOUND_ROW.visit,
    FOUND_ROW.previous,
    FOUND_ROW.next,
    FOUND_ROW.sideTitle,
    KEEP_SHOPPING.title,
    NO_PHOTO,
  ]

  it('says the ticket words', () => {
    expect(LIST_CARD.title).toBe('Paste Your List.')
    expect(FOUND_ROW.title).toBe('Found This Week')
    expect(FOUND_ROW.visit).toBe('Visit Shop')
    expect(KEEP_SHOPPING.title).toBe('Keep Shopping')
    expect(NO_PHOTO).toBe('No Photo Yet')
  })

  it('puts headings and buttons in Title Case', () => {
    for (const h of headings) {
      for (const [i, word] of h.split(' ').entries()) {
        if (i > 0 && SMALL.has(word)) continue
        expect(word.charAt(0), `${h}: ${word}`).toBe(word.charAt(0).toUpperCase())
      }
    }
  })

  it('uses none of the banned words, em dashes or parentheses', () => {
    for (const line of headings) {
      expect(line, line).not.toMatch(/\b(verified|confirmed|all|every|only)\b|100%|Cue buys|[—()]/i)
    }
  })
})
