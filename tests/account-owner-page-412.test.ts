// =============================================================================
// Ticket 412 (My Account round 3, owners, Blend 1; founder 2026-12-19).
//   * greeting: one line from their data, never "0", "All Caught Up." when clear
//   * the cover card: cover photo, or No Cover Photo Yet set in type with the
//     O1 bar and Add a Cover Photo as an amber link (B1: one primary button)
//   * One Thing Today: eyebrow names the page, a button, Why This Tip?
//   * This Week vs Last: no red, no "down"; a slow week says what to try
//   * Then, When You Have Time: the other Needs You items and every to-do
//     linked; it ends, with Business Home
//   * off switches for O1 and O2 (a cookie); hiding one hides it everywhere (D3)
//   * flag off: the old owner page
// =============================================================================

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/image', () => ({
  default: (props: { src: string; alt: string }) => createElement('img', { src: props.src, alt: props.alt }),
}))
vi.mock('@/lib/actions/account/ownerSwitches', () => ({ setOwnerBlockAction: async () => {} }))

import { OwnerCoverCard } from '@/components/account/refresh/owner/OwnerCoverCard'
import { ThenWhenYouHaveTime } from '@/components/account/refresh/owner/ThenWhenYouHaveTime'
import { accountRows } from '@/lib/account/refresh/member'
import {
  ONE_THING_BUTTON,
  isUp,
  oneThingStepId,
  ownerNote,
  parseHidden,
  serializeHidden,
  slowWeekLine,
  thenItems,
  weekVsLast,
  type AccountOneThing,
} from '@/lib/account/refresh/owner'
import type { OwnerPageFacts } from '@/lib/account/refresh/ownerData'
import type { NeedsYouItem } from '@/lib/dashboard/home'
import type { PageToDos } from '@/lib/listings/pageToDos'

const PAGE: OwnerPageFacts = {
  id: 'p1',
  name: 'Kiln & Clay Studio',
  status: 'published',
  tier: 'starter',
  publicUrl: '/atlanta/business/kiln-clay',
  coverSrc: null,
}

const REPLY: NeedsYouItem = { key: 'reviews', label: 'Reply to Reviews', detail: '1 review has no reply yet.', href: '/atlanta/business/kiln-clay#reviews-heading', count: 1 }
const MESSAGES: NeedsYouItem = { key: 'messages', label: 'Answer Messages', detail: '2 messages waiting for a reply.', href: '/dashboard/messages', count: 2 }

const ONE_REPLY: AccountOneThing = { key: 'reply', label: 'Reply to Reviews', why: 'A reply shows you listen.', href: REPLY.href }
const ONE_STEP: AccountOneThing = { key: 'step', label: 'Add Your Hours', why: 'Hours answer the first question.', href: '/dashboard/pages/p1/edit#hours' }

const TODOS: PageToDos = {
  open: [
    { id: 'hours', label: 'Add Your Hours', done: false, weight: 8, area: 'Hours & Location', href: '/dashboard/pages/p1/edit#hours' },
    { id: 'social', label: 'Add a Social Link', done: false, weight: 3, area: 'Contact & Buttons', href: '/dashboard/pages/p1/edit#social' },
  ],
  done: [{ id: 'tagline', label: 'Tagline', done: true, weight: 5, area: 'Basics', href: '/dashboard/pages/p1/edit#tagline' }],
  doneCount: 1,
  total: 3,
  editHref: '/dashboard/pages/p1/edit',
}

const WEEK_UP = weekVsLast(
  { reviews: { now: 3, before: 1 }, views: { now: 120, before: 90 }, posts: { now: 1, before: 1 } },
  'compare'
)
const WEEK_SLOW = weekVsLast(
  { reviews: { now: 0, before: 2 }, views: null, posts: { now: 0, before: 0 } },
  'none'
)

const html = (el: ReturnType<typeof createElement>) => renderToStaticMarkup(el)
const hrefs = (s: string) => [...s.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1])

describe('the greeting line', () => {
  it('says what is waiting, then a good week', () => {
    expect(ownerNote({ needs: [REPLY], week: WEEK_UP })).toBe('1 Review to Answer · Your Page Had a Good Week.')
    expect(ownerNote({ needs: [MESSAGES, REPLY], week: null })).toBe('2 Messages Waiting · 1 Review to Answer.')
  })

  it('on Free, counts new reviews and never says to answer them (ticket 487)', () => {
    const read = (count: number): NeedsYouItem => ({ ...REPLY, label: 'Read New Reviews', count })
    expect(ownerNote({ needs: [read(2)], week: null })).toBe('2 New Reviews.')
    expect(ownerNote({ needs: [read(1)], week: null })).toBe('1 New Review.')
  })

  it('never says 0 or a slow week, and is calm when clear', () => {
    expect(ownerNote({ needs: [], week: WEEK_SLOW })).toBe('All Caught Up.')
    expect(ownerNote({ needs: [], week: null })).not.toMatch(/\b0\b|Fewer|slow|quiet/i)
  })

  it('keeps to two things', () => {
    const receipts: NeedsYouItem = { key: 'receipts', label: 'Verify Receipts', detail: '', href: '/dashboard/receipts', count: 3 }
    expect(ownerNote({ needs: [MESSAGES, REPLY, receipts], week: null }).split(' · ')).toHaveLength(2)
  })
})

describe('O2 on the owner page', () => {
  it('reads up only from "More"', () => {
    expect(isUp('3 More')).toBe(true)
    expect(isUp('2 Fewer')).toBe(false)
    expect(isUp('Same as Last Week')).toBe(false)
    expect(isUp(null)).toBe(false)
  })

  it('a slow week says what to try, never "down"', () => {
    const line = slowWeekLine(WEEK_SLOW)
    expect(line).toMatch(/post|photo/)
    expect(line).not.toMatch(/down|%/i)
    expect(slowWeekLine(WEEK_UP)).toBeNull()
  })
})

describe('the cover card', () => {
  it('with no cover: set in type, the O1 bar, Add a Cover Photo to #photos as a link', () => {
    const out = html(createElement(OwnerCoverCard, { page: PAGE, oneThing: ONE_REPLY, todos: TODOS, week: WEEK_UP }))
    expect(out).toContain('data-cover="none"')
    expect(out).toContain('No Cover Photo Yet')
    expect(out).toContain('role="progressbar"')
    expect(out).toContain('Your Page · 1 of 3 Done')
    expect(hrefs(out)).toContain('/dashboard/pages/p1/edit#photos')
    expect(out).not.toMatch(/<img/)
    // B1: one primary (filled) button on the card, and it is One Thing Today's.
    expect(out.match(/rounded-full bg-gold/g)).toHaveLength(1)
    expect(out).toMatch(/text-amber[^"]*"[^>]*>Add a Cover Photo/)
  })

  it('with a cover: the photo, the page named on it, no O1 bar in the slot', () => {
    const out = html(
      createElement(OwnerCoverCard, { page: { ...PAGE, coverSrc: '/c.jpg' }, oneThing: ONE_STEP, todos: null, week: WEEK_UP })
    )
    expect(out).toContain('data-cover="photo"')
    expect(out).toContain('src="/c.jpg"')
    expect(out).toContain('alt=""')
    expect(out).toContain('Kiln &amp; Clay Studio')
    expect(out).not.toContain('No Cover Photo Yet')
    expect(out).not.toContain('role="progressbar"')
  })

  it('One Thing Today names the page, has its button and Why This Tip?', () => {
    const out = html(createElement(OwnerCoverCard, { page: PAGE, oneThing: ONE_STEP, todos: null, week: null }))
    expect(out).toContain('One Thing Today · Kiln &amp; Clay Studio')
    expect(out).toContain('data-key="step"')
    expect(out).toContain(`aria-label="${ONE_THING_BUTTON.step}, Kiln &amp; Clay Studio"`)
    expect(hrefs(out)).toContain('/dashboard/pages/p1/edit#hours')
    expect(out).toContain('Why This Tip?')
  })

  it('Why This Tip? mentions review replies only on plans that have them (ticket 487)', () => {
    const why = (tier: string) =>
      html(createElement(OwnerCoverCard, { page: { ...PAGE, tier }, oneThing: ONE_STEP, todos: null, week: null }))
    expect(why('free')).toContain(
      'We pick one thing a day: the biggest step left on your page first, then a post or a photo idea.'
    )
    expect(why('free')).not.toContain('waiting for a reply')
    for (const tier of ['starter', 'growth', 'premium']) {
      expect(why(tier)).toContain('We pick one thing a day: reviews waiting for a reply first,')
    }
  })

  it('This Week vs Last: views, reviews, then Posts This Month apart; no red', () => {
    const out = html(createElement(OwnerCoverCard, { page: PAGE, oneThing: ONE_REPLY, todos: null, week: WEEK_UP }))
    expect(out).toContain('This Week vs Last')
    expect(out.indexOf('Page Views')).toBeLessThan(out.indexOf('New Reviews'))
    expect(out.indexOf('New Reviews')).toBeLessThan(out.indexOf('Posts This Month'))
    expect(out).toContain('30 More')
    expect(out).not.toMatch(/text-red|bg-red|down/i)
    expect(out).toContain('Hide These Numbers')
  })

  it('O2 hidden: no numbers, a Show switch', () => {
    const out = html(createElement(OwnerCoverCard, { page: PAGE, oneThing: ONE_REPLY, todos: null, week: null }))
    expect(out).not.toContain('data-testid="week-vs-last"')
    expect(out).toContain('Show This Week vs Last')
  })
})

describe('Then, When You Have Time', () => {
  it('leaves out what One Thing Today already says', () => {
    expect(thenItems([MESSAGES, REPLY], ONE_REPLY).map((n) => n.key)).toEqual(['messages'])
    expect(thenItems([MESSAGES, REPLY], ONE_STEP).map((n) => n.key)).toEqual(['messages', 'reviews'])
  })

  it('links every row and every to-do; it ends, with Business Home', () => {
    const out = html(
      createElement(ThenWhenYouHaveTime, { pageName: PAGE.name, items: [MESSAGES], todos: TODOS, o1Hidden: false, coverShown: true })
    )
    const links = hrefs(out)
    expect(links).toContain('/dashboard/messages')
    for (const t of [...TODOS.open, ...TODOS.done]) expect(links).toContain(t.href)
    expect(links).toContain('/dashboard')
    expect(out).toContain('That&#x27;s everything for today.')
    expect(out).toContain('Hide the Checklist')
    expect(out).toContain('role="progressbar"')
  })

  it('no cover: the bar is in the cover slot, not twice', () => {
    const out = html(
      createElement(ThenWhenYouHaveTime, { pageName: PAGE.name, items: [], todos: TODOS, o1Hidden: false, coverShown: false })
    )
    expect(out).toContain('data-testid="page-todos"')
    expect(out).not.toContain('role="progressbar"')
  })

  it('not overwhelming: One Thing step left out, next 3 out, the rest fold (founder 12-20)', () => {
    const many: PageToDos = {
      ...TODOS,
      open: Array.from({ length: 9 }, (_, i) => ({
        id: `s${i}`,
        label: `Step ${i}`,
        done: false,
        weight: 9 - i,
        area: 'Basics',
        href: `/dashboard/pages/p1/edit#s${i}`,
      })),
      total: 10,
    }
    const one: AccountOneThing = { key: 'step', label: 'Step 0', why: '', href: '/dashboard/pages/p1/edit#s0' }
    expect(oneThingStepId(one, many)).toBe('s0')
    expect(oneThingStepId(ONE_REPLY, many)).toBeUndefined()
    const out = html(
      createElement(ThenWhenYouHaveTime, { pageName: PAGE.name, items: [], todos: many, o1Hidden: false, coverShown: true, leaveOut: 's0' })
    )
    const open = out.slice(out.indexOf('data-testid="page-todos-open"'), out.indexOf('data-testid="page-todos-more"'))
    expect((open.match(/<li[ >]/g) ?? []).length).toBe(3)
    expect(open).not.toContain('#s0"')
    expect(open).toContain('#s1"')
    expect(out).toContain('See 5 More Steps')
    expect(out).toContain('9 left. Today&#x27;s is above. Here are the next 3.')
    // Folded rows are still links into the editor.
    for (const i of [4, 5, 6, 7, 8]) expect(hrefs(out)).toContain(`/dashboard/pages/p1/edit#s${i}`)
  })

  it('only the One Thing step left: no list under it', () => {
    const out = html(
      createElement(ThenWhenYouHaveTime, {
        pageName: PAGE.name,
        items: [],
        todos: { ...TODOS, open: TODOS.open.slice(0, 1) },
        o1Hidden: false,
        coverShown: true,
        leaveOut: 'hours',
      })
    )
    expect(out).not.toContain('data-testid="page-todos"')
  })

  it('O1 hidden or complete: no list; hidden offers Show', () => {
    const hidden = html(
      createElement(ThenWhenYouHaveTime, { pageName: PAGE.name, items: [], todos: TODOS, o1Hidden: true, coverShown: true })
    )
    expect(hidden).not.toContain('data-testid="page-todos"')
    expect(hidden).toContain('Show the Checklist')
    const complete = html(
      createElement(ThenWhenYouHaveTime, {
        pageName: PAGE.name,
        items: [],
        todos: { ...TODOS, open: [], done: [...TODOS.done], doneCount: 1, total: 1 },
        o1Hidden: false,
        coverShown: true,
      })
    )
    expect(complete).not.toContain('data-testid="page-todos"')
    expect(complete).toContain('That&#x27;s everything for today.')
  })
})

describe('Your Account rows for owners', () => {
  const base = { savedCount: 0, reviewsCount: 0, collectiveSoon: true, receipts: null, claim: null }
  it('lead with Business Home and the page count', () => {
    expect(accountRows({ ...base, pages: 1 })[0]).toEqual({ href: '/dashboard', title: 'Business Home', meta: '1 Page' })
    expect(accountRows({ ...base, pages: 3 })[0]?.meta).toBe('3 Pages')
  })
  it('members keep their rows', () => {
    expect(accountRows(base).map((r) => r.title)).not.toContain('Business Home')
  })
})

describe('off switches', () => {
  it('round-trips the cookie and ignores junk', () => {
    expect([...parseHidden('o2,o1,zz')].sort()).toEqual(['o1', 'o2'])
    expect(parseHidden(undefined).size).toBe(0)
    expect(serializeHidden(new Set(['o2', 'o1'] as const))).toBe('o1,o2')
  })
})

describe('page wiring', () => {
  const src = readFileSync(path.join(process.cwd(), 'app/account/(overview)/page.tsx'), 'utf8')
  it('owners get Blend 1 only with the flag on and a page read', () => {
    expect(src).toMatch(/shell\.isOwner && !ownedReadFailed && isFeatureEnabled\('accountRefresh'\)/)
    expect(src).toContain("pickPageId('/account', ownedPages, shell.cookiePageId)")
    expect(src).toMatch(/if \(home\) \{[\s\S]*<RefreshOwnerHome/)
  })
  it('the old owner page is still there for flag off', () => {
    expect(src).toContain('const greeting = (')
    expect(src).toContain('label="Business Home"')
  })
})

