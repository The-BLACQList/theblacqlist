// Ticket 347: Cue knows the search. The page facts name the tab, the trust
// level, the Near Me distance, the view, and Cue's own earlier picks; and the
// Near Me point the address already holds goes to Cue as `near`.

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { discoverPage, parsePagePath } from '@/lib/assistant/page'
import { addressNearPoint } from '@/lib/assistant/near'

const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'

function facts(path: string): string {
  const ref = parsePagePath(path)
  if (ref?.kind !== 'discover') throw new Error(`not a discover page: ${path}`)
  return discoverPage(ref).facts
}

describe('the page facts', () => {
  it('a bare list is just the results page', () => {
    expect(facts('/discover')).toBe('Search results page.')
  })

  it('names the tab, the trust level and the distance, never the point', () => {
    const f = facts(
      '/discover?q=hair&tab=creators&trust_tier=verified&lat=33.749&lng=-84.388&radius=10'
    )
    expect(f).toContain('search "hair"')
    expect(f).toContain('Creators tab')
    expect(f).toContain('trust level verified')
    expect(f).toContain('within 10 mi of the visitor')
    expect(f).not.toContain('33.749')
    expect(f).not.toContain('84.388')
  })

  it('Businesses is the default and goes unsaid', () => {
    expect(facts('/discover?tab=businesses')).toBe('Search results page.')
  })

  it('says when it is the map', () => {
    expect(facts('/map?q=hair')).toBe('Map view of search results: search "hair".')
  })

  it('says when the page shows Cue’s earlier picks', () => {
    expect(facts(`/map?cue=${A}.${B}`)).toContain(
      'showing only the 2 businesses Cue picked in an earlier answer'
    )
    expect(facts(`/discover?cue=${A}`)).toContain(
      'showing only the business Cue picked in an earlier answer'
    )
    expect(facts('/discover?cue=nope')).toBe('Search results page.')
  })

  it('Show Only Open Now lets Cue’s picks go and stays on the map', () => {
    const ref = parsePagePath(`/map?q=hair&cue=${A}&page=2`)
    if (ref?.kind !== 'discover') throw new Error('not discover')
    const action = discoverPage(ref).actions.open_now
    expect(action).toMatchObject({ kind: 'link', href: '/map?q=hair&open_now=1' })
  })
})

describe('Near Me from the address', () => {
  it('reads a whole location, rounded', () => {
    expect(addressNearPoint('?lat=33.7490123&lng=-84.3879876&radius=5')).toEqual({
      lat: 33.749,
      lng: -84.388,
    })
  })

  it('a partial or missing location is none', () => {
    expect(addressNearPoint('')).toBeNull()
    expect(addressNearPoint('?lat=33.7&lng=-84.3')).toBeNull()
  })

  it('streamCue sends it before ever asking the browser', () => {
    const ask = readFileSync(resolve(__dirname, '..', 'lib/assistant/ask.ts'), 'utf8')
    const at = ask.indexOf('addressNearPoint(window.location.search)')
    expect(at).toBeGreaterThan(-1)
    expect(at).toBeLessThan(ask.indexOf('await getNearPoint()'))
  })
})
