import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { SiloKeyMap } from '@/components/flow-map/silo/SiloPanels'
import { ViewBar } from '@/components/flow-map/silo/SiloViewBar'
import { SILO, overlaps, scrollForFloor, slideClear } from '@/lib/spend/silo-layout'

const read = (f: string) => readFileSync(`components/flow-map/silo/${f}`, 'utf8')
const CSS = read('silo.css')
const EXPERIENCE = read('SiloExperience.tsx')
const SCENE = read('SiloScene.tsx')
/** The ticket's own block, to the end of the file. */
const BLOCK = CSS.slice(CSS.indexOf('Room for the map (ticket 498'))

const bar = (view: 'demo' | 'live', links: number) =>
  renderToStaticMarkup(
    createElement(ViewBar, { view, links, figures: '$5 spent. 5 receipts.', onView: () => {} })
  )

describe('Ticket 498: the one-line top', () => {
  it('always says when the data is sample data', () => {
    expect(bar('demo', 221)).toContain('<b>Demo</b> · Sample Data')
  })

  it('says what Live counts, with one link and with many', () => {
    expect(bar('live', 1)).toContain('<b>Live</b> · 1 Link<')
    expect(bar('live', 1204)).toContain('<b>Live</b> · 1,204 Links<')
  })

  it('starts closed and says so', () => {
    expect(bar('demo', 221)).toContain('aria-expanded="false"')
    expect(bar('demo', 221)).not.toContain('ps-views')
  })

  it('shows only behind the switch, in full screen', () => {
    expect(EXPERIENCE).toMatch(/\{tighten && full && \(?\s*<ViewBar/)
  })

  it('never blocks More or Exit', () => {
    expect(BLOCK).toMatch(/\.ps-bar \{\s*display: block;\s*pointer-events: none;/)
    expect(BLOCK).toMatch(/\.ps-bar > \* \{\s*pointer-events: auto;/)
  })
})

describe('Ticket 498: switched off, nothing changes', () => {
  it('scopes every rule to the switch or to parts only it shows', () => {
    const rules = BLOCK.slice(BLOCK.indexOf('*/') + 2)
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('{')
      .slice(0, -1)
      .map((s) => s.split(/[;}]/).at(-1)!.trim())
      .filter((s) => s && !s.startsWith('@media'))
    expect(rules.length).toBeGreaterThan(20)
    for (const rule of rules)
      for (const selector of rule.split(/,(?![^(]*\))/))
        expect(selector.trim()).toMatch(/\[data-tight\]|^\.ps-(bar|pill|views)/)
  })
})

describe('Ticket 498: keys and the ride', () => {
  it('names W for what it does on a string', () => {
    const keys = (onString: boolean) =>
      renderToStaticMarkup(
        createElement(SiloKeyMap, {
          shortcutsOn: true,
          onShortcutsChange: () => {},
          hasYou: false,
          onString,
        })
      )
    expect(keys(true)).toContain('Whole string, or back to your stop')
    expect(keys(false)).not.toContain('Whole string')
  })

  it('stops the ride at the last floor while a string is lit', () => {
    expect(scrollForFloor(SILO.y.length - 1)).toBeLessThan(1)
    expect(SCENE).toMatch(/full && stringOn\(\) \? scrollForFloor\(shape\.y\.length - 1, shape\) : 1/)
  })
})

describe('Ticket 498: the list in full screen', () => {
  it('scrolls under a finger, with the way out pinned above it', () => {
    const list = String.raw`\[data-tight\]\[data-mode='list'\]`
    expect(BLOCK).toMatch(new RegExp(`${list} \\.silo \\{\\s*overflow-y: auto;`))
    expect(BLOCK).toMatch(new RegExp(`${list} \\.dock > button \\{\\s*position: fixed;`))
    // A blur here would pin the buttons to the dock, a whole list away.
    expect(BLOCK).toMatch(new RegExp(`${list} \\.dock \\{[^}]*backdrop-filter: none;`))
  })

  it('opens at its top', () => {
    expect(EXPERIENCE).toContain('if (showList && tighten && section) section.scrollTop = 0')
  })
})

describe('Ticket 498: names stay clear of the controls', () => {
  const name = (l: number, w = 160) => ({ l, t: 300, r: l + w, b: 326 })
  const button = { l: 180, t: 310, r: 314, b: 354 }

  it('leaves a name alone when nothing is in the way', () => {
    expect(slideClear(name(20, 100), [button], 320)).toBe(0)
  })

  it('slides a name off a button, and keeps it on the screen', () => {
    const shift = slideClear(name(100), [button], 320)
    const moved = name(100 + shift)
    expect(shift).toBeLessThan(0)
    expect(overlaps(moved, button)).toBe(false)
    expect(moved.l).toBeGreaterThanOrEqual(8)
  })

  it('pulls a name back from the edge', () => {
    expect(slideClear(name(-30), [], 320)).toBe(38)
  })

  it('stays on its dot when there is no room beside the button', () => {
    expect(slideClear(name(60, 200), [{ ...button, l: 0, r: 320 }], 320)).toBe(0)
  })
})
