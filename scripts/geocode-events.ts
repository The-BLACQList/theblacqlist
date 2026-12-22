/**
 * Ticket 414 round 4: one-time fill of event venue map points. Events saved
 * before 20270116000000_event_lat_lng.sql have a venue address but no
 * lat/lng; new saves are mapped by lib/listings/eventGeocode.ts. Published,
 * in-person events that start from now on, with an address and no point, get
 * one via the same geocoder (OSM Nominatim, then Census; 1.1s spacing per
 * Nominatim's usage policy). Failure-tolerant per row: a miss keeps null
 * (no pin). Prints counts only, never addresses.
 *
 * Usage (GATE-DATA against production; run on staging first):
 *   DATABASE_URL=postgres://... npx tsx scripts/geocode-events.ts [--dry-run]
 */
import { Client } from 'pg'
import { eventGeocodeInput } from '../lib/listings/eventGeocode'
import { geocodeAddress } from '../lib/listings/geocode'

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function main() {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL is required')
  const dry = process.argv.includes('--dry-run')
  const db = new Client({ connectionString: url })
  await db.connect()

  const { rows } = await db.query<{
    listing_id: string
    is_online: boolean | null
    venue_address: string | null
    city_text: string | null
    state: string | null
  }>(`
    SELECT d.listing_id, d.is_online, d.venue_address, d.city_text, d.state
    FROM listing_details_event d
    JOIN listings l ON l.id = d.listing_id
    WHERE l.status = 'published' AND l.deleted_at IS NULL
      AND coalesce(d.is_online, false) = false
      AND d.venue_address IS NOT NULL AND d.lat IS NULL
      AND d.starts_at >= now() - interval '1 day'
  `)
  console.log(`to geocode: ${rows.length}${dry ? ' (dry run)' : ''}`)

  let ok = 0
  let fail = 0
  for (const [i, row] of rows.entries()) {
    const input = eventGeocodeInput({
      isOnline: row.is_online === true,
      venueAddress: row.venue_address,
      cityText: row.city_text,
      state: row.state,
    })
    const geo = input ? await geocodeAddress(input) : null
    if (geo) {
      if (!dry) {
        await db.query('UPDATE listing_details_event SET lat = $1, lng = $2 WHERE listing_id = $3 AND lat IS NULL', [
          geo.lat,
          geo.lng,
          row.listing_id,
        ])
      }
      ok++
    } else {
      fail++
    }
    if ((i + 1) % 25 === 0) console.log(`${i + 1}/${rows.length} ok=${ok} fail=${fail}`)
    await sleep(1100)
  }
  console.log(`DONE ok=${ok} fail=${fail}${dry ? ' (dry run, nothing written)' : ''} (misses keep null lat/lng: no pin)`)
  await db.end()
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
