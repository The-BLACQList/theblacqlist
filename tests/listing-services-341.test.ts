// =============================================================================
// Ticket 341: listing pages read services without a deleted_at filter
// =============================================================================
// The services table has no deleted_at column (rows are hard-deleted), so a
// `.is('deleted_at', null)` on a services read fails with Postgres 42703 and
// returns no rows. On the public listing page that hid every owner's services
// and logged an error on each page view. These checks keep every services read
// free of deleted_at.
// =============================================================================

import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'

import { describe, it, expect } from 'vitest'

const ROOT = path.resolve(__dirname, '..')
const read = (rel: string) => readFileSync(path.join(ROOT, rel), 'utf8')

/**
 * Each `.from('services')` chain: the rest of its line plus every following
 * line that continues the chain (starts with `.`).
 */
function servicesChains(src: string): string[] {
  const lines = src.split('\n')
  const chains: string[] = []
  lines.forEach((line, i) => {
    const at = line.search(/\.from\(\s*['"]services['"]\s*\)/)
    if (at === -1) return
    const parts = [line.slice(at)]
    for (let j = i + 1; j < lines.length; j++) {
      const next = lines[j] ?? ''
      if (!next.trimStart().startsWith('.')) break
      parts.push(next)
    }
    chains.push(parts.join('\n'))
  })
  return chains
}

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(path.join(ROOT, dir))) {
    if (name === 'node_modules' || name.startsWith('.')) continue
    const rel = path.join(dir, name)
    if (statSync(path.join(ROOT, rel)).isDirectory()) sourceFiles(rel, out)
    else if (/\.(ts|tsx)$/.test(name)) out.push(rel)
  }
  return out
}

describe('ticket 341: services reads never filter on deleted_at', () => {
  it('the services table never gained a deleted_at column', () => {
    const migrations = readdirSync(path.join(ROOT, 'supabase/migrations'))
      .filter((f) => f.endsWith('.sql'))
      .map((f) => read(path.join('supabase/migrations', f)))
      .join('\n')
    expect(migrations).not.toMatch(/ALTER TABLE\s+(public\.)?services\b[^;]*deleted_at/i)
  })

  it('the listing page reads services without deleted_at', () => {
    const chains = servicesChains(read('lib/listings/entityPage.ts'))
    expect(chains.length).toBeGreaterThan(0)
    for (const chain of chains) expect(chain).not.toContain('deleted_at')
  })

  it('no services read in app/, lib/ or components/ uses deleted_at', () => {
    const offenders: string[] = []
    for (const file of ['app', 'lib', 'components'].flatMap((d) => sourceFiles(d))) {
      for (const chain of servicesChains(read(file))) {
        if (chain.includes('deleted_at')) offenders.push(file)
      }
    }
    expect(offenders).toEqual([])
  })
})
