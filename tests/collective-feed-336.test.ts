// =============================================================================
// Ticket 336: The Collective's Latest feed (founder 2026-12-08)
// =============================================================================
// Founder: "the report a problem button covers the receipt live feed and we
// don't want this. I also want the receipt live feed a bit bigger to show more
// than 2 updates at a time." Then: "I don't want report a problem at the top
// either." So on a computer the pill hides on The Collective and the report
// moves into the More sheet; the feed lists five receipts and sheds rows only
// when the window is too short.
// =============================================================================

import { readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, it, expect } from 'vitest'

import { TICKER_ROWS } from '@/lib/spend/collective-demo'

const ROOT = path.resolve(__dirname, '..')
const read = (rel: string) => readFileSync(path.join(ROOT, rel), 'utf8')

const CSS = read('components/flow-map/silo/silo.css')

describe('the Latest feed', () => {
  it('lists five receipts in Demo and Live', () => {
    expect(TICKER_ROWS).toBe(5)
    expect(read('components/flow-map/silo/SiloPanels.tsx')).toContain('items.slice(0, TICKER_ROWS)')
    expect(read('components/flow-map/silo/SiloExperience.tsx')).toContain(
      'recentDemoArrivals(arrivalSeq, demoLinked.length, TICKER_ROWS)'
    )
    expect(read('app/(public)/flow-map/page.tsx')).toContain('.slice(0, TICKER_ROWS)')
  })

  it('takes the rest of the column and drops rows only when it runs out of room', () => {
    expect(CSS).toContain('grid-template-rows: auto auto auto auto minmax(0, 1fr);')
    expect(CSS).toContain('container: ticker / size;')
    expect(CSS).toMatch(/@container ticker \(max-height: 81px\) \{\s*\.ticker li:nth-child\(n \+ 3\)/)
  })

  it('is never hidden whole by window height any more', () => {
    expect(CSS).not.toMatch(/max-height: 820px\) \{\s*\.ticker \{\s*display: none/)
  })

  it('moves the color key into More up to 840px tall, so the feed keeps three rows', () => {
    expect(CSS).toMatch(
      /@media \(min-width: 760px\) and \(max-height: 840px\) \{\s*\.hud \.legend \{\s*display: none;/
    )
  })

  it('ends above the dock where the dock reaches over the column', () => {
    expect(CSS).toMatch(
      /@media \(min-width: 760px\) and \(max-width: 959px\) and \(min-height: 501px\) \{\s*\.ticker \{\s*padding-bottom: 66px;/
    )
  })
})

describe('Report a Problem on The Collective', () => {
  it('hides the pill on the computer layout', () => {
    expect(read('components/feedback/ReportProblemButton.tsx')).toContain(
      "pathname === '/flow-map' && 'lift-over-map-sheet report-on-collective'"
    )
    expect(read('app/globals.css')).toMatch(
      /@media \(min-width: 760px\) and \(min-height: 501px\) \{\s*\.report-on-collective \{\s*display: none;/
    )
  })

  it('offers the report in More while the pill is mounted (signed in)', () => {
    const btn = read('components/feedback/ReportProblemButton.tsx')
    expect(btn).toContain('setReportOpener(')
    expect(btn).toContain('return () => setReportOpener(null)')
    const exp = read('components/flow-map/silo/SiloExperience.tsx')
    expect(exp).toContain('const openReport = useReportOpener()')
    expect(exp).toMatch(/\{openReport && \([\s\S]*?Report a Problem/)
  })

  it('keeps the phone pill and leaves the More item off phones', () => {
    expect(CSS).toMatch(
      /@media \(max-width: 759px\), \(max-height: 500px\) \{\s*\.more-report \{\s*display: none;/
    )
  })
})
