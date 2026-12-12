/**
 * Builds data/geo/us-zips.csv from the public-domain Census ZCTA Gazetteer
 * (ticket 214).
 *
 * Source (downloaded 2026-12-11):
 *   ZIP Code Tabulation Areas, centre points — Census 2024 Gazetteer:
 *     https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2024_Gazetteer/2024_Gaz_zcta_national.zip
 *
 * Usage (download and unzip first; the file is read as data only):
 *   npx tsx scripts/geo/build-us-zips.ts <2024_Gaz_zcta_national.txt>
 *
 * Writes data/geo/us-zips.csv. Load it with `pnpm seed:us-zips`.
 */

import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { buildUsZipRows, toZipCsv } from '../../lib/geo/usZips'

const [gazPath] = process.argv.slice(2)
if (!gazPath) {
  console.error('Usage: npx tsx scripts/geo/build-us-zips.ts <2024_Gaz_zcta_national.txt>')
  process.exit(1)
}

const rows = buildUsZipRows(readFileSync(gazPath, 'utf8'))
const out = resolve(__dirname, '../../data/geo/us-zips.csv')
writeFileSync(out, toZipCsv(rows))
console.log(`Wrote ${rows.length} ZIPs to ${out}`)
