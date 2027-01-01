/**
 * Checks for a national seed batch (ticket 506): the --file and --manifest
 * flags, the whole-file check before the first write, and the manifest line
 * that makes a batch undoable. Pure, so it can be tested without a database.
 */

import { resolveCategorySlug } from '../../lib/categories/retired'
import { VALID_CTA_TYPES } from '../../lib/constants/listing'
import { SEED_CITIES } from '../data/cities'
import { describeTarget, flagValue } from './seed-guards'

/** Problems stay small when a batch does. */
export const MAX_BATCH_LIVE = 250

export function resolveBatchFlags(
  argv: readonly string[]
): { file: string; manifest: string } | null {
  const file = flagValue(argv, '--file')
  const manifest = flagValue(argv, '--manifest')
  const named = argv.some((a) => a.startsWith('--file') || a.startsWith('--manifest'))
  if (!named) return null
  if (!file || !manifest) {
    throw new Error('--file=<batch.json> and --manifest=<list.jsonl> go together. Both need a value.')
  }
  if (flagValue(argv, '--only')) throw new Error('--only picks city files. Leave it out with --file.')
  return { file, manifest }
}

export interface BatchRow {
  name: string
  slug: string
  tagline: string
  description: string
  city_slug: string | null
  city_text: string
  state: string
  category_slug: string
  website_url: string | null
  status: string
  cta_type?: string
  _verified?: { on?: string; sources?: unknown[] } | null
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** Everything wrong with a batch, one line each. Empty means it can be seeded. */
export function batchProblems(
  rows: readonly BatchRow[],
  lookups: { cities: Record<string, string>; categories: Record<string, string> }
): string[] {
  const problems: string[] = []
  const seen = new Set<string>()
  for (const row of rows) {
    const say = (what: string) => problems.push(`${row.name || '(no name)'} (${row.slug}): ${what}`)

    if (!row.name?.trim()) say('no name')
    if (!SLUG.test(row.slug ?? '')) say('slug is not lowercase words joined by hyphens')
    if (seen.has(row.slug)) say('same slug twice in this file')
    seen.add(row.slug)
    if (!row.tagline?.trim() || !row.description?.trim()) say('needs a tagline and a description')
    if (!lookups.categories[resolveCategorySlug(row.category_slug)])
      say(`unknown category ${row.category_slug}`)
    if (row.cta_type && !VALID_CTA_TYPES.some((c) => c === row.cta_type)) say(`unknown button ${row.cta_type}`)
    if (row.status !== 'published' && row.status !== 'draft') say(`unknown status ${row.status}`)

    const town = row.city_text?.trim()
    const state = row.state?.trim()
    if (!town || !/^[A-Z]{2}$/.test(state ?? '')) {
      say('needs city_text and a two-letter state')
    } else if (row.city_slug) {
      if (!lookups.cities[row.city_slug]) say(`unknown city ${row.city_slug}`)
    } else {
      const ours = SEED_CITIES.find(
        (c) => c.state === state && c.cityText.toLowerCase() === town.toLowerCase()
      )
      if (ours) say(`is in ${ours.label}; set city_slug to ${ours.slug}`)
    }

    if (!row._verified?.on || !row._verified.sources?.length) say('no proof under _verified')
    if (row.status === 'published' && !/^https?:\/\//i.test(row.website_url ?? ''))
      say('live pages need the business website')
  }
  const live = rows.filter((r) => r.status === 'published').length
  if (live > MAX_BATCH_LIVE) problems.push(`${live} live pages; the most in one batch is ${MAX_BATCH_LIVE}`)
  return problems
}

/** One JSON line per page added. Undo reads the id, and the project so it can't cross over. */
export function manifestLine(
  row: { slug: string; name: string; status: string },
  id: string,
  supabaseUrl: string
): string {
  const project = describeTarget(supabaseUrl)?.ref ?? null
  return `${JSON.stringify({ id, slug: row.slug, name: row.name, status: row.status, project, added_at: new Date().toISOString() })}\n`
}
