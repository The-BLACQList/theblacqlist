import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'

// Ticket 210: shoppers see "Shop", never "Marketplace", and the hero never
// says "verified". The route stays /marketplace, so hrefs, table names and
// identifiers are left alone; only the text a shopper reads is checked.

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name)
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.tsx') ? [p] : []
  })
}

const SHOPPER_PAGES = [...files('app/(public)/marketplace'), ...files('app/(public)/vendors')]

/** Text a shopper reads: JSX text, and the words inside quotes or template strings. */
function shopperText(src: string): string[] {
  const out: string[] = []
  for (const m of src.matchAll(/>([^<>{}]+)</g)) out.push(m[1] ?? '')
  for (const m of src.matchAll(/(['`])((?:(?!\1).)*)\1/g)) out.push(m[2] ?? '')
  return out.filter((t) => !/^\/|^@\/|marketplace_|^[a-z_]+$/.test(t.trim()))
}

describe('Shop label (210)', () => {
  it.each(SHOPPER_PAGES)('%s says Shop, not Marketplace', (file) => {
    const hits = shopperText(readFileSync(file, 'utf8')).filter((t) => /\bMarketplace\b/.test(t))
    expect(hits).toEqual([])
  })

  it('the hero line drops "verified" and "Every"', () => {
    const src = readFileSync('app/(public)/marketplace/(index)/page.tsx', 'utf8')
    expect(src).toContain('Products and services from Black-owned businesses, in one place.')
    expect(src).not.toMatch(/verified Black-owned|Every purchase/)
    expect(src).toContain('The BLACQList Shop')
  })

  it('the footer link says Shop and still goes to /marketplace', () => {
    const src = readFileSync('components/nav/public-footer.tsx', 'utf8')
    expect(src).toContain("{ label: 'Shop', href: '/marketplace', active: true, soon: 'marketplace' }")
  })

  it('the opening-soon cover names it The Shop', () => {
    const src = readFileSync('lib/features/opening-soon.ts', 'utf8')
    expect(src).toContain("name: 'The Shop'")
  })
})
