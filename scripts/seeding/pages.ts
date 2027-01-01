/** Every Page we have or plan, for spotting repeats (ticket 507). */

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SEED_CITIES } from '../data/cities'
import type { Existing } from './leads'

const here = dirname(fileURLToPath(import.meta.url))
export const work = join(here, '.work')
export const national = join(here, '..', 'data', 'national')
export const readJson = <T>(...path: string[]) => JSON.parse(readFileSync(join(...path), 'utf8')) as T

/** Pass a batch to leave its own rows out, so it can be built twice. */
export function knownPages(exceptBatch?: string): Existing[] {
  const pages = readJson<{ rows: Existing[] }>(work, 'existing-prod.json').rows
  for (const c of SEED_CITIES) pages.push(...readJson<Existing[]>(here, '..', 'data', c.file))
  for (const f of existsSync(national) ? readdirSync(national) : [])
    if (f.endsWith('.json') && f !== `${exceptBatch}.json`) pages.push(...readJson<Existing[]>(national, f))
  return pages
}
