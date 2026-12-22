// =============================================================================
// Founder 12-19: "the your page and to-dos should link to the relevant edit or
// area page. I don't want to have to guess what else is left to do."
//   * pageToDos: every Page Strength item, open first by weight, each a link
//     to the edit card it is filled in (the edit page opens that tab)
//   * plan-aware: nothing a Free page can't reach is listed
//   * PageToDoList: every row an <a>, 44px, named with the page
// =============================================================================

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { PageToDoList } from '@/components/account/refresh/PageToDoList'
import { computePageChecklist, type ChecklistItem } from '@/lib/ai/checklist'
import { tabForAnchor } from '@/lib/listings/editTabs'
import { FINISH_ITEMS } from '@/lib/listings/finishItems'
import { pageToDos } from '@/lib/listings/pageToDos'

const EMPTY_LISTING = {
  tagline: null,
  meta_title: null,
  meta_description: null,
  cover_image_path: null,
  logo_path: null,
  entity_type: 'business',
}

const EMPTY_DETAILS = {
  description: null,
  phone: null,
  website_url: null,
  social_instagram: null,
  social_facebook: null,
  social_tiktok: null,
  social_youtube: null,
  social_twitter: null,
  social_linkedin: null,
  cta_type: null,
  founded_year: null,
  price_range: null,
}

const PLACE = { locationType: 'physical', onMap: false, serviceArea: false, extraButtons: 0, locationCardShown: true }

const item = (id: string, weight: number, passed: boolean): ChecklistItem => ({
  id,
  label: id,
  hint: '',
  category: 'recommended',
  weight,
  passed,
})

describe('pageToDos', () => {
  const pro = computePageChecklist(EMPTY_LISTING, EMPTY_DETAILS, 0, 0, 0, 'premium', null, PLACE)
  const creator = computePageChecklist(
    { ...EMPTY_LISTING, entity_type: 'creator' },
    EMPTY_DETAILS,
    0,
    0,
    0,
    'premium',
    { nicheCount: 0, hasSample: false },
    PLACE
  )

  it('links every item to an edit card that opens a tab, never plain text', () => {
    for (const items of [pro.items, creator.items]) {
      const todos = pageToDos(items, 'p1')
      expect(todos.open.length + todos.done.length).toBe(items.length)
      for (const t of [...todos.open, ...todos.done]) {
        expect(FINISH_ITEMS[t.id], t.id).toBeDefined()
        expect(t.href).toMatch(/^\/dashboard\/pages\/p1\/edit#[a-z-]+$/)
        expect(tabForAnchor(t.href.split('edit')[1]), t.id).not.toBeNull()
        expect(t.area).not.toBe('Edit Page')
      }
    }
  })

  it('says each open item as an ask in Title Case, and done ones as the noun', () => {
    const todos = pageToDos([item('cover', 8, false), item('hours', 10, true)], 'p1')
    expect(todos.open[0]).toMatchObject({
      label: 'Add a Cover Photo',
      area: 'Photos & Video',
      href: '/dashboard/pages/p1/edit#photos',
    })
    expect(todos.done[0]).toMatchObject({ label: 'Hours', area: 'Contact & Buttons', href: '/dashboard/pages/p1/edit#hours' })
    for (const t of pageToDos(pro.items, 'p1').open) {
      expect(t.label, t.id).toMatch(/^([A-Z0-9][^\s]*|a|an|the|of|on|to|or|for)( ([A-Z0-9][^\s]*|a|an|the|of|on|to|or|for))*$/)
      expect(t.label).not.toMatch(/CTA|meta|SEO/i)
    }
  })

  it('puts the biggest wins first, and counts match the meter', () => {
    const todos = pageToDos([item('tagline', 4, false), item('hours', 10, false), item('logo', 8, true)], 'p1')
    expect(todos.open.map((t) => t.id)).toEqual(['hours', 'tagline'])
    expect(todos.doneCount).toBe(1)
    expect(todos.total).toBe(3)
    expect(todos.editHref).toBe('/dashboard/pages/p1/edit')
  })

  it('lists nothing a Free page cannot reach', () => {
    const free = pageToDos(computePageChecklist(EMPTY_LISTING, EMPTY_DETAILS, 0, 0, 0, 'free', null, PLACE).items, 'p1')
    const ids = free.open.map((t) => t.id)
    expect(ids).not.toContain('gallery')
    expect(ids).not.toContain('social')
    expect(ids).not.toContain('extra_button')
    expect(ids).toContain('cover')
    const premium = pro.items.map((i) => i.id)
    expect(premium).toEqual(expect.arrayContaining(['gallery', 'social', 'extra_button']))
  })
})

describe('PageToDoList', () => {
  const todos = pageToDos([item('cover', 8, false), item('hours', 10, false), item('tagline', 10, true)], 'p1')
  const out = renderToStaticMarkup(
    createElement(PageToDoList, { id: 'whats-left', title: "What's Left on Your Page", pageName: 'Kiln & Clay', todos })
  )

  it('makes every open and done row a 44px link to its card', () => {
    expect(out).toContain('href="/dashboard/pages/p1/edit#hours"')
    expect(out).toContain('href="/dashboard/pages/p1/edit#photos"')
    expect(out).toContain('href="/dashboard/pages/p1/edit#basics"')
    const rows = out.match(/<a [^>]*href="\/dashboard\/pages\/p1\/edit#[^"]+"[^>]*>/g) ?? []
    expect(rows).toHaveLength(3)
    for (const a of rows) expect(a).toContain('min-h-11')
  })

  it('names each link with the page, and says Done in words', () => {
    expect(out).toContain('aria-label="Set Your Hours, Kiln &amp; Clay"')
    expect(out).toContain('aria-label="One-Line Tagline, Done, Kiln &amp; Clay"')
    expect(out).toContain('In Contact &amp; Buttons')
    expect(out).toContain('Done (1)')
    expect(out).toContain('2 left.')
    expect(out).toContain('aria-valuetext="1 of 3 Done"')
  })

  it('keeps an Edit Page link when everything is done', () => {
    const doneOut = renderToStaticMarkup(
      createElement(PageToDoList, {
        id: 'whats-left',
        title: "What's Left on Your Page",
        pageName: 'Kiln & Clay',
        todos: pageToDos([item('tagline', 10, true)], 'p1'),
      })
    )
    expect(doneOut).toContain('Your page is complete.')
    expect(doneOut).toContain('href="/dashboard/pages/p1/edit"')
    expect(doneOut).not.toContain('data-testid="page-todos-open"')
  })
})

describe('Business Home', () => {
  const src = readFileSync(path.join(process.cwd(), 'app/dashboard/page.tsx'), 'utf8')
  it('shows the linked list behind FEATURE_ACCOUNT_REFRESH, the checklist card otherwise', () => {
    expect(src).toContain("isFeatureEnabled('accountRefresh')")
    expect(src).toMatch(/todos \? \(\s*<PageToDoList/)
    expect(src).toContain('<OwnerFinish pageId={listing.id} items={checklist} />')
  })
})
