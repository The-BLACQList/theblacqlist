// Ticket 383 (My Account H6): the overview's new order for members.
//   * members: greeting, This Week Near You, Since You Last Came + Pick Up,
//     Recently Saved, Activity and Contributions (stats strip), The Collective, footer
//   * owners keep their order, claim card and business rows
//   * one claim prompt for members: a Contributions row, no big card
//   * the two heavy blocks stream behind Suspense
//   * counts and pages come from the menu's data, read once per view
//   * the week and Since You Last Came share the member reads

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const REPO_ROOT = path.resolve(__dirname, '..')
const source = (p: string) => readFileSync(path.join(REPO_ROOT, p), 'utf8')

const mocks = vi.hoisted(() => ({
  after: vi.fn(),
  loadYourWeek: vi.fn(),
  loadResume: vi.fn(),
  loadSinceLastCame: vi.fn(),
  bumpVisit: vi.fn(),
}))
vi.mock('next/server', () => ({ after: mocks.after }))
vi.mock('@/lib/account/yourWeekData', () => ({ loadYourWeek: mocks.loadYourWeek }))
vi.mock('@/lib/account/resume', () => ({ loadResume: mocks.loadResume }))
vi.mock('@/lib/account/sinceLastCameData', () => ({
  loadSinceLastCame: mocks.loadSinceLastCame,
  bumpVisit: mocks.bumpVisit,
}))
vi.mock('@/lib/supabase/server', () => ({ createServiceClient: () => ({ service: true }) }))

import { NotesIsland, WeekIsland } from '@/components/account/AccountHomeIslands'
import { ResumeCard } from '@/components/account/ResumeCard'
import { SinceYouLastCame } from '@/components/account/SinceYouLastCame'
import { ThisWeekNearYou } from '@/components/account/ThisWeekNearYou'
import { WeeklyEditCard } from '@/components/account/WeeklyEditCard'

type El = { type: unknown; props: { children?: unknown } }
const kids = (el: El) => [el.props.children].flat(2).filter(Boolean) as El[]

const PAGE = 'app/account/(overview)/page.tsx'

describe('the overview order', () => {
  const src = source(PAGE)
  const memberReturn = src.slice(src.indexOf('if (memberHome) {'), src.lastIndexOf('  return ('))
  const ownerReturn = src.slice(src.lastIndexOf('  return ('))
  const inOrder = (block: string, names: string[]) => {
    const at = names.map((n) => block.indexOf(n))
    expect(at.every((i) => i >= 0)).toBe(true)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
  }

  it('gives members the new order', () => {
    inOrder(memberReturn, [
      '{greeting}',
      '<WeekIsland',
      '{notes}',
      '{recentlySaved}',
      '{activityRows}',
      '{collectivePanel}',
      '{footer}',
    ])
    expect(memberReturn).not.toContain('businessOrClaim')
  })

  it('keeps the owners’ order', () => {
    inOrder(ownerReturn, [
      '{greeting}',
      '{accountHomeOn && notes}',
      '<WeeklyEditCard />',
      '{collectivePanel}',
      '{recentlySaved}',
      '{activityRows}',
      '{businessOrClaim}',
      '{footer}',
    ])
  })

  it('is the new order only for members with the flag on', () => {
    expect(src).toContain("const memberHome = accountHomeOn && isMember")
    expect(src).toContain('const isMember = !shell.isOwner')
  })

  it('streams the two heavy blocks behind Suspense', () => {
    expect(memberReturn).toMatch(/<Suspense fallback=\{<WeekSkeleton \/>\}>\s*<WeekIsland/)
    expect(src).toMatch(/<Suspense fallback=\{isMember \? <NotesSkeleton \/> : null\}>\s*<NotesIsland/)
  })

  it('shows members one claim prompt: a row, not the big card', () => {
    expect(src).toContain('{memberHome && <RowLink href="/claim" label="Own a Business? Claim Your Page" />}')
    expect(src).toContain(') : memberHome ? null : (')
    // The menu's Own a Business? card is still there for members.
    expect(source('components/account/SignedInShell.tsx')).toContain('afterGroups={data.isOwner ? undefined : <OwnBusinessCard />}')
  })

  it('moves the numbers out of the greeting for members, into one line', () => {
    expect(src).toContain('{!memberHome && (')
    expect(src).toContain('aria-label="Your Numbers"')
  })

  it('reads counts and pages from the menu’s data, not again', () => {
    expect(src).toContain('getShellData(user)')
    expect(src).not.toContain("count: 'exact'")
    expect(src).not.toMatch(/\.eq\('owner_user_id'/)
    expect(source('lib/account/shellData.ts')).toMatch(/export const getShellData = cache\(/)
  })

  it('greets in Title Case', () => {
    expect(src).toContain("`Welcome Back, ${displayName}.` : 'Welcome Back.'")
  })
})

describe('the shared member reads', () => {
  it('both blocks read the city, zone, saves and interests through the cached reads', () => {
    for (const file of ['lib/account/yourWeekData.ts', 'lib/account/sinceLastCameData.ts']) {
      const src = source(file)
      for (const read of ['memberHome(', 'memberTimezone(', 'memberSavedIds(', 'memberInterestCategories(']) {
        expect(src).toContain(read)
      }
      expect(src).not.toContain('homeCityFor(')
    }
    const reads = source('lib/account/memberReads.ts')
    expect(reads.match(/= cache\(/g)).toHaveLength(4)
  })
})

describe('WeekIsland', () => {
  const props = { supabase: {} as never, userId: 'u1', interests: ['food'], offerEdit: true }

  it('carries the Weekly Edit offer itself when the week has cards', async () => {
    mocks.loadYourWeek.mockResolvedValue({ hero: { key: 'x' } })
    const out = kids((await WeekIsland(props)) as El)
    expect(out.map((k) => k.type)).toEqual([ThisWeekNearYou])
    expect(mocks.loadYourWeek).toHaveBeenCalledWith(props.supabase, 'u1', { interests: ['food'] })
  })

  it('shows the offer card under a quiet week', async () => {
    mocks.loadYourWeek.mockResolvedValue({ hero: null })
    const out = kids((await WeekIsland(props)) as El)
    expect(out.map((k) => k.type)).toEqual([ThisWeekNearYou, WeeklyEditCard])
  })

  it('shows no offer when there is none to make', async () => {
    mocks.loadYourWeek.mockResolvedValue({ hero: null })
    const out = kids((await WeekIsland({ ...props, offerEdit: false })) as El)
    expect(out.map((k) => k.type)).toEqual([ThisWeekNearYou])
  })
})

describe('NotesIsland', () => {
  beforeEach(() => {
    mocks.after.mockReset()
    mocks.loadSinceLastCame.mockReset()
    mocks.loadResume.mockResolvedValue([])
  })
  const props = { supabase: {} as never, userId: 'u1', interests: [] as string[] }

  it('for a member, shows Since You Last Came beside the resume card and moves the window after', async () => {
    mocks.loadSinceLastCame.mockResolvedValue({ items: [] })
    const out = kids((await NotesIsland({ ...props, member: true })) as El)
    expect(out.map((k) => k.type)).toEqual([SinceYouLastCame, ResumeCard])
    expect(mocks.after).toHaveBeenCalledTimes(1)
    const later = mocks.after.mock.calls[0]![0] as () => unknown
    later()
    expect(mocks.bumpVisit).toHaveBeenCalledWith({ service: true }, 'u1')
  })

  it('for an owner, shows only the resume card and records no visit', async () => {
    const out = kids((await NotesIsland({ ...props, member: false })) as El)
    expect(out.map((k) => k.type)).toEqual([ResumeCard])
    expect(mocks.loadSinceLastCame).not.toHaveBeenCalled()
    expect(mocks.after).not.toHaveBeenCalled()
  })

  it('collapses when empty, so no gap is left', async () => {
    const el = (await NotesIsland({ ...props, member: false })) as { props: { className: string } }
    expect(el.props.className).toContain('empty:hidden')
  })
})
