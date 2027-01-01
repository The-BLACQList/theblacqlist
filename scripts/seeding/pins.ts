/**
 * Find the map pin for each street in a batch's copy file.
 *
 *   npx tsx scripts/seeding/pins.ts --batch=nyc-1
 *
 * Uses the US Census address service (free, no key). A pin is kept only when
 * the match has the same house number and ZIP. No match means no pin, and the
 * page still shows its street. Run before build.ts.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { pinFrom, type Copy } from './rows'

const batch = process.argv.find((a) => a.startsWith('--batch='))?.slice(8)
if (!batch || !/^[a-z0-9-]+$/.test(batch)) throw new Error('Needs --batch=<name>')
const path = `scripts/seeding/copy/${batch}.json`

async function main() {
  const copy = JSON.parse(readFileSync(path, 'utf8')) as Record<string, Copy>
  const todo = Object.values(copy).filter((c) => c.street && c.zip && !c.pin)
  const missed: string[] = []
  const look = async () => {
    for (let c = todo.shift(); c; c = todo.shift()) {
      const q = new URLSearchParams({ address: `${c.street!.replace(/[, ]+(?:#|\d+(?:st|nd|rd|th) fl|fl|floor|ste|suite|unit|apt)\b.*$/i, '')}, ${c.zip}`, benchmark: 'Public_AR_Current', format: 'json' })
      try {
        const res = await fetch(`https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?${q}`, { signal: AbortSignal.timeout(20_000) })
        const pin = res.ok ? pinFrom(await res.json(), c) : null
        if (pin) c.pin = pin
        else missed.push(`${c.name}: ${c.street}, ${c.zip} (${res.status})`)
      } catch (e) {
        missed.push(`${c.name}: ${e instanceof Error ? e.message : e}`)
      }
    }
  }
  await Promise.all([look(), look(), look()])
  writeFileSync(path, `{\n${Object.entries(copy).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n}\n`)
  console.log(`${Object.values(copy).filter((c) => c.pin).length} pins, ${missed.length} without`)
  missed.forEach((m) => console.log(`  ${m}`))
}

main().catch((e) => { console.error(e); process.exit(1) })
