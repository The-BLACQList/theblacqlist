// Track 3d Save Products (founder "mix of b and c", 2026-12-15): the bookmark
// on Shop cards and product pages, the product_saves API and Saved Items.

import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

import {
  inSaveOrder,
  keysFromRows,
  parseSaveTarget,
  PENDING_SAVE_MS,
  readPending,
  SAVE_COPY,
  SAVED_ITEMS_PATH,
  saveColumn,
  saveKey,
  signInHref,
  writePending,
} from '@/lib/marketplace/productSaves'

const root = path.resolve(__dirname, '..')
const code = (p: string) =>
  fs
    .readFileSync(path.join(root, p), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1')

const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const C = '33333333-3333-4333-8333-333333333333'

const BANNED = /\b(verified|confirmed|all|every|only)\b|100%|[—()]/i
const SMALL = new Set(['a', 'an', 'and', 'at', 'by', 'for', 'in', 'of', 'on', 'or', 'the', 'to', 'with', 'from'])

function expectTitleCase(h: string) {
  for (const [i, word] of h.split(' ').entries()) {
    if (i > 0 && SMALL.has(word.toLowerCase()) && word === word.toLowerCase()) continue
    expect(word.charAt(0), `${h}: ${word}`).toBe(word.charAt(0).toUpperCase())
  }
}

describe('save targets', () => {
  it('accepts a known kind and a UUID, nothing else', () => {
    expect(parseSaveTarget('seller', A)).toEqual({ kind: 'seller', id: A })
    expect(parseSaveTarget('directory', B)).toEqual({ kind: 'directory', id: B })
    expect(parseSaveTarget('service', A)).toBeNull()
    expect(parseSaveTarget('seller', 'not-a-uuid')).toBeNull()
    expect(parseSaveTarget('seller', 42)).toBeNull()
  })

  it('maps each kind to its own column and key', () => {
    expect(saveColumn('seller')).toBe('product_id')
    expect(saveColumn('directory')).toBe('directory_product_id')
    expect(saveKey({ kind: 'seller', id: A })).not.toBe(saveKey({ kind: 'directory', id: A }))
    expect(
      keysFromRows([
        { product_id: A, directory_product_id: null },
        { product_id: null, directory_product_id: B },
      ])
    ).toEqual([saveKey({ kind: 'seller', id: A }), saveKey({ kind: 'directory', id: B })])
  })

  it('keeps save order and counts items the Shop no longer shows', () => {
    const keys = [saveKey({ kind: 'directory', id: B }), saveKey({ kind: 'seller', id: C }), saveKey({ kind: 'seller', id: A })]
    const items = [
      { kind: 'seller' as const, id: A, name: 'a' },
      { kind: 'directory' as const, id: B, name: 'b' },
    ]
    const r = inSaveOrder(keys, items)
    expect(r.items.map((i) => i.name)).toEqual(['b', 'a'])
    expect(r.gone).toBe(1)
  })
})

describe('signed-out save', () => {
  it('keeps the tap for a day, then drops it', () => {
    const t = { kind: 'seller' as const, id: A }
    const raw = writePending(t, 1000)
    expect(readPending(raw, 1000 + 60_000)).toEqual(t)
    expect(readPending(raw, 1000 + PENDING_SAVE_MS + 1)).toBeNull()
    expect(readPending(null, 0)).toBeNull()
    expect(readPending('{bad json', 0)).toBeNull()
    expect(readPending(JSON.stringify({ kind: 'seller', id: 'x', at: 0 }), 0)).toBeNull()
  })

  it('sends the shopper to sign in and back', () => {
    expect(signInHref('/marketplace/products/mug?x=1')).toBe('/sign-in?next=%2Fmarketplace%2Fproducts%2Fmug%3Fx%3D1')
  })
})

describe('wiring', () => {
  it('puts the bookmark on every Shop card and on both product pages', () => {
    expect(code('components/marketplace/home/ShopItemCard.tsx')).toContain(
      '<SaveItemButton kind={item.kind} id={item.id} name={item.name} />'
    )
    const page = code('app/(public)/marketplace/products/[slug]/page.tsx')
    expect(page).toContain('<SaveItemButton kind="seller" id={product.id} name={product.name} variant="page" />')
    expect(page).toContain('<SaveItemButton kind="directory" id={product.id} name={product.name} variant="page" />')
  })

  it('uses the site bookmark, never a heart, and stays above the card link', () => {
    const btn = code('components/marketplace/saves/SaveItemButton.tsx')
    expect(btn).toContain('Bookmark')
    expect(btn).not.toMatch(/Heart/)
    expect(btn).toContain('aria-pressed={saved}')
    expect(btn).toContain('z-10')
    expect(btn).toContain('aria-live="polite"')
  })

  it('reads saved state in the browser so Shop pages stay cached', () => {
    const store = code('components/marketplace/saves/savedItemsStore.ts')
    expect(store).toContain("fetch('/api/product-saves', { cache: 'no-store' })")
    expect(store).toContain('useSyncExternalStore')
  })

  it('writes saves as the shopper, so RLS is the boundary', () => {
    const route = code('app/api/product-saves/route.ts')
    expect(route).toContain("isFeatureEnabled('marketplaceOpen')")
    expect(route).toMatch(/untyped\(supabase\)\s*\.from\('product_saves'\)/)
    expect(route).not.toMatch(/untyped\(db\)|db\s*\.from\('product_saves'\)/)
  })

  it('gates Saved Items on the Shop flag, signs in first and is never indexed', () => {
    const page = code('app/account/saved-items/page.tsx')
    expect(page).toContain("if (!isFeatureEnabled('marketplaceOpen')) notFound()")
    expect(page).toContain('redirect(`/sign-in?next=${encodeURIComponent(SAVED_ITEMS_PATH)}`)')
    expect(page).toContain('robots: { index: false, follow: false }')
    expect(SAVED_ITEMS_PATH).toBe('/account/saved-items')
    expect(code('lib/account/shellNav.ts')).toContain("...(flags.shop ? [{ href: '/account/saved-items', label: 'Saved Items' }] : [])")
  })

  it('reads saved items through the public Shop filters', () => {
    const src = code('lib/marketplace/savedItems.ts')
    expect(src).toContain('.from(PURCHASABLE_PRODUCTS_VIEW)')
    expect(src).toContain(".eq('status', 'listed')")
    expect(src).toContain(".eq('directory_brands.status', 'listed')")
  })
})

describe('Track 3d copy rules', () => {
  it('puts headings, labels and buttons in Title Case', () => {
    for (const h of [SAVE_COPY.title, SAVE_COPY.emptyTitle, SAVE_COPY.browse, SAVE_COPY.loadFailed, SAVE_COPY.count(3), SAVE_COPY.remove('Mug')]) {
      expectTitleCase(h)
    }
  })

  it('uses none of the banned words, em dashes or parentheses', () => {
    const lines = [
      SAVE_COPY.save('Mug'),
      SAVE_COPY.remove('Mug'),
      SAVE_COPY.saved('Mug'),
      SAVE_COPY.removed('Mug'),
      SAVE_COPY.failed,
      SAVE_COPY.title,
      SAVE_COPY.count(1),
      SAVE_COPY.emptyTitle,
      SAVE_COPY.emptyBody,
      SAVE_COPY.browse,
      SAVE_COPY.gone(1),
      SAVE_COPY.gone(2),
      SAVE_COPY.loadFailed,
      SAVE_COPY.loadFailedBody,
    ]
    for (const line of lines) expect(line, line).not.toMatch(BANNED)
  })
})
