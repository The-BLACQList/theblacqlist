// Ticket 505: people type to Cue in lowercase and leave off the area code.
// Every phone and address here is made up.
import { readFileSync } from 'node:fs'
import { describe, it, expect } from 'vitest'
import { sanitizeForPrompt, validateOutput } from '@/lib/ai/sanitize'

const clean = (s: string) => sanitizeForPrompt(s, 500)

describe('505: addresses typed the way people type', () => {
  const cases: Array<[string, string]> = [
    ['22 mlk dr', '[removed]'],
    ['22 MLK dr', '[removed]'],
    ['im at 22 mlk dr need dinner', 'im at [removed] need dinner'],
    ['1420 ralph david abernathy blvd', '[removed]'],
    ['1420 Ralph david Abernathy blvd sw', '[removed]'],
    ['brunch near 1200 dr. martin luther king jr. dr', 'brunch near [removed]'],
    ['1200 dr martin luther king jr dr apt 4 tonight', '[removed] tonight'],
    ['100 old st augustine rd', '[removed]'],
    ['100 Old St Augustine Rd', '[removed]'],
    ['55 park pl', '[removed]'],
    ['55 park place', '[removed]'],
    ['55 Park place', '[removed]'],
    ['dinner by 55 park place please', 'dinner by [removed] please'],
    ['i live at 9 cedar court', 'i live at [removed]'],
    ['my address is 18 cedar court', 'my address is [removed]'],
    ['staying at 340 peachtree way', 'staying at [removed]'],
    ['pick me up from 77 lake terrace', 'pick me up from [removed]'],
    ['19 sunny ct, lunch after', '[removed], lunch after'],
    ['meet at 5 pm 123 main st', 'meet at 5 pm [removed]'],
    ['22 mlk dr, we want brunch', '[removed], we want brunch'],
    ['22 mlk dr, dinner at 7', '[removed], dinner at 7'],
    ['22 mlk dr atlanta ga 30312 brunch', '[removed] brunch'],
    ['22 mlk dr, atlanta, ga', '[removed]'],
    ['22 mlk dr brunch in atlanta', '[removed] brunch in atlanta'],
    ['123 main st and 22 mlk dr', '[removed] and [removed]'],
  ]
  it.each(cases)('%s', (input, expected) => {
    expect(clean(input)).toBe(expected)
  })
})

describe('505: phone numbers without an area code', () => {
  const cases: Array<[string, string]> = [
    ['555-0142', '[removed]'],
    ['call 555-0142', 'call [removed]'],
    ['call me at 555 0142 after 5', 'call me at [removed] after 5'],
    ['my number is 5550142', 'my number is [removed]'],
    ['text 555.0142', 'text [removed]'],
    ['555–0142', '[removed]'],
    ['404 - 555 - 0142', '[removed]'],
    ['404–555–0142', '[removed]'],
    ['Phone: 800-1600', 'Phone: [removed]'],
    ['404-555-0142 or 555-0143', '[removed] or [removed]'],
  ]
  it.each(cases)('%s', (input, expected) => {
    expect(clean(input)).toBe(expected)
  })
})

describe('505: what people ask for stays as they wrote it', () => {
  const untouched = [
    '2 coffee shops near auburn ave',
    '5 black restaurants near auburn ave',
    '3 spots off edgewood ave',
    'something 10 minutes from peachtree st',
    'dinner at 7 pm near auburn ave',
    'a 10 minute drive',
    '20 min drive from midtown',
    'im 20 minutes away, 15 minute drive',
    'party of 10 dinner place',
    'for 2 kids friendly place',
    'at 8 quiet place downtown',
    '5 star place to eat',
    'a 5 star brunch place',
    'need 2 tickets plz',
    'under $50 brunch place',
    '$20 lunch place',
    'near 10 mile trail',
    '10 best way to eat',
    'i have 3 kids and 2 hours',
    'need 1 good dr near me',
    '1200 extra sq ft',
    '4 friends visiting st louis',
    'since 2004 caring for auburn ave',
    'Since 2004 proud neighbors of auburn ave',
    'Mon 900-1730, Sat 800-1600',
    'Packages $350-1200',
    'Packages $ 350-1225',
    'Room for 250-1200',
    'Hosts 225-1275 people',
    'Founded 1998, open 2024-2026',
    'Serving 30312-1234',
    'open 365 2026 season',
    'Order 5550142 candles',
    'photo 17f82a73-a814-4217-b38e-b34c269deec8',
    'Serves 1,250-2000',
  ]
  it.each(untouched)('%s', (input) => {
    expect(clean(input)).toBe(input)
  })
})

it('505: the check on what the AI writes is unchanged', () => {
  expect(validateOutput('Packages run 350-1225 a day.', 200)).toEqual({ ok: true, text: 'Packages run 350-1225 a day.' })
  expect(validateOutput('Call 404-555-0142.', 200)).toEqual({ ok: false, reason: 'contains_phone' })
})

it('505: the Privacy Policy says the Cue filter can miss things', () => {
  const page = readFileSync('app/(public)/privacy/PrivacyPolicy.tsx', 'utf8').replace(/\s+/g, ' ')
  expect(page).toContain(
    'a phone number, a street address, or a link. Our filter can miss things, so leave out anything you don&apos;t want shared. Cue also knows'
  )
})

it('505: a long message is still quick to clean', () => {
  const long = '22 aa bb cc dd ee '.repeat(1500)
  const start = performance.now()
  sanitizeForPrompt(long, 500)
  expect(performance.now() - start).toBeLessThan(500)
})
