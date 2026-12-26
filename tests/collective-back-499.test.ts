import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const SRC = readFileSync('components/flow-map/silo/SiloExperience.tsx', 'utf8')
const part = (from: string, to: string) => {
  const a = SRC.indexOf(from)
  const b = SRC.indexOf(to, a)
  expect(a, from).toBeGreaterThan(-1)
  expect(b, to).toBeGreaterThan(a)
  return SRC.slice(a, b)
}

describe('Ticket 499: Back clears the string first', () => {
  it('adds an entry only for a string lit in full screen, and only one', () => {
    expect(SRC).toContain('const stringHoldsBack = full && showScene && stringModel !== null')
    expect(SRC).toContain('if (stringHoldsBack && !isStringEntry()) pushEntry(STRING_ENTRY)')
  })

  it('lights no string with the switch off, so nothing is added', () => {
    expect(part('const stringModel = useMemo', '}, [')).toMatch(/!tighten/)
  })

  it('clears the string the same way the X does', () => {
    expect(part('function onBack(', 'useEffect(')).toContain('clearString()')
    expect(SRC).toContain('onClear={clearString}')
  })

  it('leaves full screen in one tap with a string lit', () => {
    expect(part('const exitFull', '}, [])')).toContain(
      'isStringEntry() && !droppingEntry.current ? -2 : -1'
    )
  })
})
