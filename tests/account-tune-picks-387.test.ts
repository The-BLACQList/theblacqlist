// =============================================================================
// Ticket 387 (My Account round 2): Tune Your Picks.
//   * the action saves the whole list to the onboarding metadata key, strictly
//   * closed with the flag off, signed out, or for an unknown interest
//   * the chips: every interest, the ones on pressed, a count to 3
//   * on the page under the picks, only while the member has fewer than 3
// =============================================================================

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  flag: true,
  user: { id: 'u1' } as { id: string } | null,
  updateUser: vi.fn(),
}))
vi.mock('@/lib/env', () => ({ isFeatureEnabled: (f: string) => f === 'accountForYou' && mocks.flag }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user: mocks.user } }),
      updateUser: mocks.updateUser,
    },
  }),
}))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))

import { TuneChips } from '@/components/account/forYou/TuneChips'
import { TUNE_UNTIL } from '@/lib/account/picks'
import { setInterestsAction } from '@/lib/actions/account/setInterests'
import { interestSummary, ONBOARDING_INTERESTS, toggleInterest } from '@/lib/onboarding/interests'

describe('setInterestsAction', () => {
  beforeEach(() => {
    mocks.flag = true
    mocks.user = { id: 'u1' }
    mocks.updateUser.mockReset().mockResolvedValue({ error: null })
  })

  it('saves the whole list, once each, to the onboarding key', async () => {
    const r = await setInterestsAction(['food-dining', 'technology', 'food-dining'])
    expect(r).toEqual({ success: true, interests: ['food-dining', 'technology'] })
    expect(mocks.updateUser).toHaveBeenCalledWith({ data: { interests: ['food-dining', 'technology'] } })
  })

  it('can clear the list', async () => {
    expect(await setInterestsAction([])).toEqual({ success: true, interests: [] })
    expect(mocks.updateUser).toHaveBeenCalledWith({ data: { interests: [] } })
  })

  it('rejects an unknown interest or a non-list, and writes nothing', async () => {
    expect(await setInterestsAction(['food-dining', 'nope'])).toEqual({ error: 'Pick from the list.' })
    expect(await setInterestsAction('food-dining')).toEqual({ error: 'Pick from the list.' })
    expect(mocks.updateUser).not.toHaveBeenCalled()
  })

  it('is closed with the flag off, and asks a signed-out visitor to sign in', async () => {
    mocks.flag = false
    expect(await setInterestsAction(['technology'])).toHaveProperty('error')
    mocks.flag = true
    mocks.user = null
    expect(await setInterestsAction(['technology'])).toEqual({ error: 'Please sign in again to change this.' })
    expect(mocks.updateUser).not.toHaveBeenCalled()
  })

  it('says so when the save fails', async () => {
    mocks.updateUser.mockResolvedValue({ error: { message: 'down' } })
    expect(await setInterestsAction(['technology'])).toEqual({ error: 'We couldn’t save that. Please try again.' })
  })
})

describe('toggleInterest', () => {
  it('turns one on at the end, or off, keeping the rest in order', () => {
    expect(toggleInterest(['a', 'b'], 'c')).toEqual(['a', 'b', 'c'])
    expect(toggleInterest(['a', 'b', 'c'], 'b')).toEqual(['a', 'c'])
  })
})

describe('TuneChips', () => {
  it('shows every interest, the saved ones pressed, and the count to 3', () => {
    const html = renderToStaticMarkup(createElement(TuneChips, { initial: ['technology'] }))
    expect(html).toContain('Tune Your Picks')
    expect(html.match(/aria-pressed=/g)).toHaveLength(ONBOARDING_INTERESTS.length)
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1)
    expect(html).toMatch(/aria-pressed="true"[^>]*>.*?Technology/)
    expect(html).toContain(`1 of ${TUNE_UNTIL} Picked`)
    expect(html).not.toContain('See Your New Picks')
  })

  // 433: a member who arrives with 3 or more sees one Your Interests row
  // with Change; the chips open from it. See Your New Picks waits for a tap.
  it('shows a Your Interests row with Change once three are on', () => {
    const html = renderToStaticMarkup(
      createElement(TuneChips, { initial: ['technology', 'food-dining', 'retail-gifts'] })
    )
    expect(html).toContain('Your Interests')
    expect(html).toContain('Technology, Food &amp; Dining +1')
    expect(html).toMatch(/<button[^>]*aria-expanded="false"[^>]*>Change/)
    expect(html).not.toContain('aria-pressed=')
    expect(html).not.toContain('See Your New Picks')
    expect(html).not.toContain('Tune Your Picks')
  })

  it('sums up four or more as the first two and how many more', () => {
    expect(interestSummary(['food-dining', 'beauty-grooming', 'technology', 'retail-gifts'])).toBe(
      'Food & Dining, Beauty & Grooming +2'
    )
    expect(interestSummary(['technology', 'food-dining'])).toBe('Technology, Food & Dining')
    expect(interestSummary([])).toBe('None Picked Yet')
  })

  it('stays open past three and counts on, opens from Change, and Done closes it', () => {
    const src = readFileSync(path.resolve(__dirname, '..', 'components/account/forYou/TuneChips.tsx'), 'utf8')
    expect(src).toContain('useState(initial.length < TUNE_UNTIL)')
    expect(src).toContain('`${picked.length} Picked`')
    expect(src).toMatch(/aria-controls="tune-chips"[\s\S]*setOpen\(false\)/)
    expect(src).toContain('<ul id="tune-chips"')
  })

  it('shows until 3, the founder’s number', () => {
    expect(TUNE_UNTIL).toBe(3)
  })
})

describe('on the page', () => {
  const src = readFileSync(path.resolve(__dirname, '..', 'app/account/(overview)/page.tsx'), 'utf8')
  const forYouReturn = src.slice(src.indexOf('if (forYou) {'), src.indexOf('if (memberHome) {'))

  it('sits right under the picks at every count, so a save never unmounts it (433)', () => {
    // 389: the For You page moved into ForYouHome; Tune still sits right under the picks.
    const home = readFileSync(path.resolve(__dirname, '..', 'components/account/forYou/ForYouHome.tsx'), 'utf8')
    expect(forYouReturn).toContain('<ForYouHome')
    expect(home).toMatch(
      /<PicksIsland[^\n]*\n\s*<\/Suspense>\n\s*<\/div>\n\s*<div id="tune-picks"[^>]*>\s*<TuneChips initial=\{interests\} choices=\{interestChoices\(discoverForYouOn\(\)\)\} \/>/
    )
    expect(home).not.toMatch(/interests\.length < TUNE_UNTIL/)
    expect(src).not.toMatch(/memberHome\) \{[\s\S]*<TuneChips/)
  })
})
