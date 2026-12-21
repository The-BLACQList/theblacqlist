// =============================================================================
// Ticket 419 (Signed-In Refresh): Saved Places on the List template.
//   * the page draws SavedView only with FEATURE_SIGNED_IN_REFRESH on, and
//     keeps today's markup (and its test-bound wording) otherwise
//   * filled: header with one Primary, list chips with counts, type-led rows
//     whose name is the link, lists as tags, controls beside the link
//   * thin: one place, one ThinNote line
//   * empty: one card, one Jost line, one sentence, two actions
// =============================================================================

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: () => {} }),
  usePathname: () => '/account/saved',
}))
vi.mock('@/lib/actions/saved-lists/createList', () => ({ createListAction: async () => null }))
vi.mock('@/lib/actions/saved-lists/renameList', () => ({ renameListAction: async () => null }))
vi.mock('@/lib/actions/saved-lists/deleteList', () => ({ deleteListAction: async () => null }))
vi.mock('@/lib/actions/saved-lists/addToList', () => ({ addToListAction: async () => null }))
vi.mock('@/lib/actions/saved-lists/removeFromList', () => ({ removeFromListAction: async () => null }))
vi.mock('@/components/entity-page/SaveButton', () => ({
  SaveButton: ({ listingId, className }: { listingId: string; className?: string }) =>
    createElement('button', { type: 'button', 'data-save': listingId, className }, 'Save'),
}))
vi.mock('@/components/account/WeeklyEditCard', () => ({
  WeeklyEditCard: () => createElement('div', { 'data-testid': 'weekly-edit' }),
}))

import { SavedView, type SavedPlace } from '@/components/signed-in/member/SavedView'

const ROOT = path.resolve(__dirname, '..')
const read = (f: string) => readFileSync(path.join(ROOT, f), 'utf8')

const place = (n: number, extra: Partial<SavedPlace> = {}): SavedPlace => ({
  saveId: `s${n}`,
  listingId: `l${n}`,
  name: `Place ${n}`,
  href: `/atlanta/place-${n}`,
  tagline: `Tagline ${n}`,
  city: 'Atlanta, GA',
  websiteUrl: null,
  memberOf: [],
  ...extra,
})

const LISTS = [
  { id: 'a', name: 'Date Night', count: 2 },
  { id: 'b', name: 'Brunch', count: 0 },
]

function render(props: Partial<Parameters<typeof SavedView>[0]> = {}) {
  return renderToStaticMarkup(
    createElement(SavedView, {
      places: [],
      total: 0,
      lists: [],
      activeList: null,
      pickerLists: [],
      interests: [],
      offerEdit: false,
      ...props,
    })
  )
}

describe('the page branches on the flag', () => {
  const src = read('app/account/saved/page.tsx')

  it('draws SavedView only with signedInRefresh on', () => {
    expect(src).toContain("isFeatureEnabled('signedInRefresh')")
    expect(src).toContain('<SavedView')
    expect(src).toContain('<SavedErrorView />')
  })

  it("keeps today's markup and wording for the flag off", () => {
    expect(src).toContain('Saved Businesses')
    expect(src).toContain('Tap Save on any business page')
    expect(src).toContain('<ListRail lists={lists}')
  })
})

describe('filled', () => {
  const html = render({
    places: [place(1, { memberOf: ['a'], websiteUrl: 'https://example.com' }), place(2)],
    total: 2,
    lists: LISTS,
    pickerLists: LISTS.map(({ id, name }) => ({ id, name })),
  })

  it('has the header with one Primary', () => {
    expect(html).toContain('My Account')
    expect(html).toContain('>Saved Places</h1>')
    expect(html).toContain('Places you saved, and the lists you sorted them into.')
    expect(html.match(/Find Places to Save/g)).toHaveLength(1)
  })

  it('shows the lists as chips, All first with its count, an empty list with no count', () => {
    expect(html).toContain('aria-label="Saved Lists"')
    expect(html).toMatch(/All Saved<span[^>]*>2<\/span>/)
    expect(html).toMatch(/Date Night<span[^>]*>2<\/span>/)
    expect(html).toMatch(/>Brunch<\/a>/)
    expect(html).not.toMatch(/\(\d+\)/)
    expect(html).toContain('New List')
  })

  it('draws type-led rows: the name is the link, controls sit beside it', () => {
    expect(html).toContain('href="/atlanta/place-1"')
    expect(html).not.toContain('<img')
    expect(html).toContain('aria-label="Visit Website, Place 1"')
    expect(html).toContain('data-save="l1"')
    expect(html).toContain('size-11')
    expect(html).toMatch(/data-kit="tag"[^>]*>Date Night</)
  })

  it('has no thin line with two places', () => {
    expect(html).not.toContain('thin-note')
  })
})

describe('a chosen list', () => {
  it('offers Rename and Delete, and a one-card empty when the list is empty', () => {
    const html = render({ places: [], total: 2, lists: LISTS, activeList: LISTS[1]! })
    expect(html).toContain('aria-current="page"')
    expect(html).toContain('Rename')
    expect(html).toContain('Delete')
    expect(html).toContain('Nothing in Brunch Yet')
    expect(html).toContain('See All Saved')
  })
})

describe('thin', () => {
  it('adds one line and one link under a single place', () => {
    const html = render({ places: [place(1)], total: 1 })
    expect(html).toContain('One place saved so far.')
    expect(html).toContain('Find Another Place')
  })
})

describe('empty', () => {
  const html = render({ interests: [{ slug: 'food', label: 'Food & Dining' }], offerEdit: true })

  it('is one card with one line, one sentence and two actions', () => {
    expect(html.match(/data-kit="empty-state"/g)).toHaveLength(1)
    expect(html).toContain('No Saved Places Yet')
    expect(html).toContain('Tap Save on any place on The BLACQList to keep it here for later.')
    expect(html).toContain('Find Places to Save')
    expect(html).toContain('See Places Picked for You')
    expect(html).not.toContain('aria-label="Saved Lists"')
  })

  it('keeps the picked interests and the Weekly Edit offer', () => {
    expect(html).toContain('Start with What You Picked')
    expect(html).toContain('href="/discover?category=food"')
    expect(html).toContain('data-testid="weekly-edit"')
  })
})
