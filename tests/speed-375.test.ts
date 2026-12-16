import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Ticket 375 (F6 Speed). These are source guards: React cache() only
// memoises inside a server render, which unit tests don't run, so what can be
// checked here is that each per-request reader goes through the cached one.

const source = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')

describe('the signed-in user is read once per request', () => {
  it('getRequestUser is a React cache() around one auth.getUser()', () => {
    const src = source('lib/supabase/requestUser.ts')
    expect(src).toMatch(/export const getRequestUser = cache\(/)
    expect(src.match(/supabase\.auth\.getUser\(\)/g)).toHaveLength(1)
  })

  // Every page pays for these: they sit in the root layout or guard a whole
  // section. A direct auth.getUser() in any of them is one more Auth round
  // trip on every signed-in view.
  const shared = [
    'components/nav/public-header.tsx',
    'components/nav/public-footer.tsx',
    'components/site-tour/SiteTourMount.tsx',
    'components/feedback/ReportProblemMount.tsx',
    'lib/tour/witness.ts',
    'lib/tour/freeMonth.ts',
    'app/account/layout.tsx',
    'app/dashboard/layout.tsx',
    'app/[citySlug]/[entityType]/[listingSlug]/page.tsx',
  ]
  it.each(shared)('%s uses getRequestUser, not auth.getUser()', (path) => {
    const src = source(path)
    expect(src).toContain('getRequestUser()')
    expect(src).not.toMatch(/\.auth\.getUser\(\)/)
  })

  it('the render guards use it; the action guards still read fresh', () => {
    const owner = source('lib/dashboard/guard.ts')
    const admin = source('lib/admin/guard.ts')
    const body = (src: string, fn: string) => src.slice(src.indexOf(`function ${fn}`)).split('\n}\n')[0]
    expect(body(owner, 'requireOwner')).toContain('getRequestUser()')
    expect(body(admin, 'requireAdmin')).toContain('getRequestUser()')
    expect(body(owner, 'getOwnerSession')).toContain('auth.getUser()')
    expect(body(admin, 'getAdminSession')).toContain('auth.getUser()')
  })
})

describe('the listing page', () => {
  it('loads the page once for metadata and render', () => {
    expect(source('lib/listings/entityPage.ts')).toMatch(
      /export const getEntityPageFromDB = cache\(loadEntityPage\)/
    )
  })

  it('reads the page and the viewer side by side', () => {
    const src = source('app/[citySlug]/[entityType]/[listingSlug]/page.tsx')
    expect(src).toMatch(
      /await Promise\.all\(\[getEntityPageFromDB\(listingSlug\), getRequestUser\(\)\]\)/
    )
    // Witness, saved/reviewed, messaging and the chapters look run together:
    // only one awaited Promise.all between the viewer read and Send As.
    const after = src.slice(src.indexOf('const isOwner ='), src.indexOf('const sendAsPages'))
    expect(after.match(/await /g)).toHaveLength(1)
  })
})

describe('Home counts', () => {
  it('reads every published page past the 1,000-row cap', () => {
    const src = source('app/page.tsx')
    expect(src).toMatch(/readAllRows\(\(afterId, limit\) =>\s*supabase\s*\.from\('listings'\)/)
  })
})

describe('no loading boundary over notFound() pages', () => {
  // A loading.tsx makes the route stream, and a streamed response has already
  // sent 200, so notFound() under it becomes a soft 404 (see
  // app/(public)/discover/(index)/loading.tsx). The root one would cover
  // every route; the city one would cover every listing.
  it.each(['app/loading.tsx', 'app/[citySlug]/loading.tsx', 'app/[citySlug]/[entityType]/loading.tsx'])(
    '%s does not exist',
    (path) => {
      expect(existsSync(join(process.cwd(), path))).toBe(false)
    }
  )
})
