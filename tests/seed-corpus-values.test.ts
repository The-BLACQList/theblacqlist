import { readFileSync, readdirSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'

// Ticket 294: rows arrived with "day": "monday" and free-text price_range.
// Both break a database CHECK, and the seed only warns on a failed hours or
// details insert, so the listing went live without hours, or without its
// description, address and phone. These are the DB rules, checked offline.
const dataDir = join(__dirname, '..', 'scripts', 'data')
const files = readdirSync(dataDir).filter((f) => f.startsWith('listings-') && f.endsWith('.json'))

// listing_details_business CHECKs (initial schema + later cta_type widening).
const PRICE = new Set(['$', '$$', '$$$', '$$$$'])
const CTA = new Set([
  'book',
  'order',
  'call',
  'message',
  'email',
  'visit',
  'get-quote',
  'shop',
  'subscribe',
  'contact',
  'commission',
  'inquire',
  'get-tickets',
  'rsvp',
  'register',
  'learn-more',
  'apply',
  'buy-now',
])
const TIME = /^\d\d:\d\d$/

type Row = {
  name: string
  cta_type: string
  price_range: string | null
  founded_year: number | null
  hours?: Array<{
    day: unknown
    open_time: string | null
    close_time: string | null
    is_closed: boolean
  }>
}

describe('seed corpus values fit the database', () => {
  for (const file of files) {
    it(`${file}`, () => {
      const rows = JSON.parse(readFileSync(join(dataDir, file), 'utf8')) as Row[]
      const bad: string[] = []
      for (const r of rows) {
        if (r.price_range != null && !PRICE.has(r.price_range))
          bad.push(`${r.name}: price_range ${r.price_range}`)
        if (!CTA.has(r.cta_type)) bad.push(`${r.name}: cta_type ${r.cta_type}`)
        if (r.founded_year != null && (r.founded_year < 1800 || r.founded_year > 2100))
          bad.push(`${r.name}: founded_year ${r.founded_year}`)
        for (const h of r.hours ?? []) {
          if (!Number.isInteger(h.day) || (h.day as number) < 0 || (h.day as number) > 6)
            bad.push(`${r.name}: day ${String(h.day)}`)
          if (!h.is_closed && !(TIME.test(h.open_time ?? '') && TIME.test(h.close_time ?? '')))
            bad.push(`${r.name}: time ${h.open_time}-${h.close_time}`)
        }
      }
      expect(bad).toEqual([])
    })
  }
})
