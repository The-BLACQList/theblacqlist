import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

/** A divider colour draws nothing without divide-y or divide-x beside it (452). */
describe('452 row lines', () => {
  it('gives every divider colour a line to colour', () => {
    const files = execFileSync('git', ['ls-files', 'app', 'components'], { encoding: 'utf8' })
      .split('\n')
      .filter((f) => f.endsWith('.tsx'))
    const lost = files.flatMap((f) =>
      readFileSync(f, 'utf8')
        .split('\n')
        .filter((l) => /\bdivide-(\[#|charcoal|hairline)/.test(l) && !/\bdivide-[xy]\b/.test(l))
        .map((l) => `${f}: ${l.trim()}`),
    )
    expect(lost).toEqual([])
  })
})
