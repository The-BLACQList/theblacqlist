// US ZIP centre points (ticket 214).
//
// "Stores near {zip}" in the My Stores sheet needs a point for a ZIP. The list
// is the Census ZIP Code Tabulation Areas Gazetteer (public domain): one centre
// point per 5-digit ZIP, built into data/geo/us-zips.csv by
// scripts/geo/build-us-zips.ts and loaded into public.us_zips by
// scripts/geo/seed-us-zips.ts. Our own copy, so no outside company sees the
// ZIP a shopper types. Pure helpers shared by the scripts and the tests.

export interface UsZipRow {
  zip: string
  lat: number
  lng: number
}

const ZIP5 = /^\d{5}$/

/** "30303", "30303-1234" or " 30303 " -> "30303"; anything else -> null. */
export function zip5(raw: string): string | null {
  const m = /^\s*(\d{5})(?:-\d{4})?\s*$/.exec(raw)
  return m ? (m[1] ?? null) : null
}

/**
 * Reads the Census Gazetteer ZCTA file (tab separated, header row:
 * GEOID ALAND AWATER ALAND_SQMI AWATER_SQMI INTPTLAT INTPTLONG). Columns are
 * found by name, since the last header carries trailing spaces.
 */
export function buildUsZipRows(gazetteer: string): UsZipRow[] {
  const lines = gazetteer.split(/\r?\n/).filter((l) => l.trim().length > 0)
  const header = (lines[0] ?? '').split('\t').map((h) => h.trim())
  const iZip = header.indexOf('GEOID')
  const iLat = header.indexOf('INTPTLAT')
  const iLng = header.indexOf('INTPTLONG')
  if (iZip < 0 || iLat < 0 || iLng < 0) throw new Error('us-zips: unexpected Gazetteer header')

  const rows: UsZipRow[] = []
  const seen = new Set<string>()
  for (const line of lines.slice(1)) {
    const f = line.split('\t').map((v) => v.trim())
    const zip = f[iZip] ?? ''
    const lat = Number(f[iLat])
    const lng = Number(f[iLng])
    if (!ZIP5.test(zip) || seen.has(zip)) continue
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) continue
    seen.add(zip)
    rows.push({ zip, lat, lng })
  }
  return rows.sort((a, b) => a.zip.localeCompare(b.zip))
}

export function toZipCsv(rows: UsZipRow[]): string {
  return ['zip,lat,lng', ...rows.map((r) => `${r.zip},${r.lat},${r.lng}`)].join('\n') + '\n'
}

/** Reads the CSV that toZipCsv wrote. */
export function fromZipCsv(text: string): UsZipRow[] {
  const rows: UsZipRow[] = []
  for (const line of text.split(/\r?\n/).slice(1)) {
    const [zip = '', lat = '', lng = ''] = line.split(',')
    if (!ZIP5.test(zip)) continue
    rows.push({ zip, lat: Number(lat), lng: Number(lng) })
  }
  return rows
}
