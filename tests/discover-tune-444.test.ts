import { readFileSync } from 'node:fs'
import path from 'node:path'

import { type ComponentType, createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

const jar = vi.hoisted(() => ({ all: [] as { name: string; value: string }[] }))
vi.mock('server-only', () => ({}))
vi.mock('next/headers', () => ({
  cookies: async () => ({ getAll: () => jar.all, get: (n: string) => jar.all.find((c) => c.name === n) }),
}))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
  usePathname: () => '/discover',
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({}) }))
vi.mock('@/lib/actions/account/setInterests', () => ({ setInterestsAction: vi.fn() }))

import { QuickBar } from '@/components/discovery/QuickBar'
import { DiscoverTune, InterestsPart, TuneBox } from '@/components/discovery/tune/DiscoverTune'
import { latestSaver } from '@/lib/discover/latestSaver'
import { guessPerson, guessRowKinds } from '@/lib/discover/person'
import {
  ALL_INTERESTS,
  interestChoices,
  ONBOARDING_INTERESTS,
  parseInterests,
  readSavedInterests,
} from '@/lib/onboarding/interests'

// Ticket 444: Tune Your Discover, Edit, and six new interests.

afterEach(() => {
  jar.all = []
})

describe('the sixteen interests', () => {
  it('offers the first ten until Personalized Discover is on, then six more after them', () => {
    expect(interestChoices(false)).toBe(ONBOARDING_INTERESTS)
    expect(interestChoices(true).slice(0, 10)).toEqual([...ONBOARDING_INTERESTS])
    expect(interestChoices(true).slice(10).map((i) => i.label)).toEqual([
      'Arts & Culture',
      'Agriculture & Sustainability',
      'Home & Living',
      'Healthcare',
      'Books & Publishing',
      'Legal & Financial',
    ])
  })
  it('saves and reads every one of them, switched on or not', () => {
    const all = ALL_INTERESTS.map((i) => i.slug)
    expect(new Set(all).size).toBe(16)
    expect(parseInterests(all)).toEqual(all)
    expect(readSavedInterests(all, ALL_INTERESTS.length).map((i) => i.slug)).toEqual(all)
  })
  it('names only real top-level categories', () => {
    const seed = readFileSync(path.resolve(process.cwd(), 'supabase/seed.sql'), 'utf8')
    for (const { slug } of ALL_INTERESTS) expect(seed, slug).toContain(`'${slug}'`)
  })
})

/** A save that answers when told to. */
function slowSave() {
  const calls: { value: string; answer: (r: { error: string } | { success: true }) => void; fail: () => void }[] = []
  const save = (value: string) =>
    new Promise<{ error: string } | { success: true }>((answer, reject) =>
      calls.push({ value, answer, fail: () => reject(new Error('offline')) })
    )
  return { calls, save }
}
const settle = () => new Promise((r) => setTimeout(r, 0))

describe('latestSaver', () => {
  it('saves one at a time and ends on the newest', async () => {
    const { calls, save } = slowSave()
    const on = { saved: vi.fn(), back: vi.fn() }
    const go = latestSaver<string>('', save, on)
    void go('a')
    void go('ab')
    void go('abc')
    expect(calls.map((c) => c.value)).toEqual(['a'])
    calls[0]!.answer({ success: true })
    await settle()
    expect(calls.map((c) => c.value)).toEqual(['a', 'abc'])
    expect(on.saved).not.toHaveBeenCalled()
    calls[1]!.answer({ success: true })
    await settle()
    expect(on.saved).toHaveBeenCalledTimes(1)
    expect(on.back).not.toHaveBeenCalled()
  })

  it('goes back to the last saved value when the newest fails, and can try again', async () => {
    const { calls, save } = slowSave()
    const on = { saved: vi.fn(), back: vi.fn() }
    const go = latestSaver<string>('', save, on)
    void go('a')
    calls[0]!.answer({ success: true })
    await settle()
    void go('ab')
    calls[1]!.answer({ error: 'No.' })
    await settle()
    expect(on.back).toHaveBeenCalledWith('a', 'No.')
    void go('ab')
    expect(calls).toHaveLength(3)
    calls[2]!.fail()
    await settle()
    expect(on.back).toHaveBeenLastCalledWith('a', expect.stringContaining('try again'))
  })

  it('skips an older failure when a newer value is waiting', async () => {
    const { calls, save } = slowSave()
    const on = { saved: vi.fn(), back: vi.fn() }
    const go = latestSaver<string>('', save, on)
    void go('a')
    void go('ab')
    calls[0]!.answer({ error: 'No.' })
    await settle()
    calls[1]!.answer({ success: true })
    await settle()
    expect(on.back).not.toHaveBeenCalled()
    expect(on.saved).toHaveBeenCalledTimes(1)
  })
})

const category = (slug: string, name: string) => ({ id: slug, slug, name, parent_id: null })
const bar = createElement(QuickBar, {
  tab: 'businesses',
  total: 9,
  refresh: true,
  cities: [],
  categories: [category('beauty-grooming', 'Beauty & Grooming'), category('food-dining', 'Food & Dining'), category('technology', 'Technology')],
  groups: [],
  counts: { attribute: {}, price: {}, openNow: 0 },
})
const page = (initial: string[], browsing = true) =>
  renderToStaticMarkup(
    createElement(
      DiscoverTune as ComponentType<{ initial: string[]; browsing: boolean; children?: ReactNode }>,
      { initial, browsing },
      bar,
      createElement(InterestsPart),
      createElement(TuneBox)
    )
  )

describe('Tune Your Discover', () => {
  it('stands in for the category chips until a member has three interests', () => {
    const html = page(['food-dining'])
    expect(html).toContain('Tune Your Discover')
    expect(html).toContain('1 Picked')
    expect(html).not.toContain('aria-label="Categories"')
    // Not beside its own open chips: it would grow on the first tap and move them.
    expect(html).not.toContain('Edit')
    expect(html.match(/aria-pressed="(true|false)"[^>]*>(<svg.*?<\/svg>)?[A-Z][^<]*&amp; /g)!.length).toBeGreaterThan(8)
  })

  it('folds to a line with Edit at three', () => {
    const html = page(['food-dining', 'technology', 'health-wellness'])
    expect(html).not.toContain('Tune Your Discover')
    expect(html).toContain('aria-expanded="false"')
    expect(html).toContain('Your 3 Interests: Food &amp; Dining, ')
    expect(html).toContain(' +1</span>')
    expect(html).toContain('aria-label="Categories"')
  })

  it('steps aside for a search, and says how many when there are any', () => {
    const none = page([], false)
    expect(none).not.toContain('Tune Your Discover')
    expect(none).not.toContain('Edit')
    expect(none).toContain('aria-label="Categories"')
    expect(page(['technology'], false)).toContain('1 Interest</span>')
  })
})

describe('the category chips', () => {
  const order = (html: string) => {
    const row = html.slice(html.indexOf('aria-label="Categories"'))
    return ['Beauty', 'Food', 'Technology'].sort((a, b) => row.indexOf(a) - row.indexOf(b))
  }
  it('put a member’s interests first, with a heart that is spoken', () => {
    const html = page(['technology', 'food-dining', 'automotive'])
    expect(order(html)).toEqual(['Food', 'Technology', 'Beauty'])
    expect(html.match(/Your Interest: /g)).toHaveLength(2)
  })
  it('are as they were for everyone else', () => {
    const html = renderToStaticMarkup(bar)
    expect(order(html)).toEqual(['Beauty', 'Food', 'Technology'])
    expect(html).not.toContain('Your Interest')
  })
})

describe('guessPerson', () => {
  const session = (interests: unknown) =>
    `base64-${Buffer.from(JSON.stringify({ user: { user_metadata: { interests } } })).toString('base64url')}`

  it('reads interests from a sign-in cookie, whole or in parts', async () => {
    jar.all = [{ name: 'sb-abc-auth-token', value: session(['food-dining', 'nope']) }]
    expect(await guessPerson()).toEqual({ signedIn: true, interests: ['food-dining'] })
    const whole = session(['technology'])
    jar.all = [
      { name: 'sb-abc-auth-token.0', value: whole.slice(0, 30) },
      { name: 'sb-abc-auth-token.1', value: whole.slice(30) },
    ]
    expect(await guessPerson()).toEqual({ signedIn: true, interests: ['technology'] })
  })
  it('never fails on a cookie it can’t read', async () => {
    jar.all = [{ name: 'sb-abc-auth-token', value: 'base64-%%%' }]
    expect(await guessPerson()).toEqual({ signedIn: true, interests: null })
    jar.all = [{ name: 'sb-abc-auth-token-code-verifier', value: 'x' }]
    expect(await guessPerson()).toEqual({ signedIn: false, interests: null })
  })
  it('expects the city rows for a member with no interests', async () => {
    jar.all = [{ name: 'sb-abc-auth-token', value: session([]) }]
    expect(await guessRowKinds()).toEqual(['city', 'new'])
  })
})
