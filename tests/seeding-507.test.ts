import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { batchProblems } from '@/scripts/lib/seed-batch'
import { CATEGORY_KEYWORDS } from '@/lib/search/categoryKeywords'
import { SEED_CITIES } from '@/scripts/data/cities'
import { certifiedUntil, cityFor, dropRepeats, emailSite, findExisting, ownWebsite, slugFor, SOURCES, townLabel, type Lead } from '@/scripts/seeding/leads'
import { keepReason, pinFrom, reviewCsv, rowProblems, toRow, type Copy, type SeedRow } from '@/scripts/seeding/rows'
import { proofProblems, type Finding } from '@/scripts/seeding/proof'
import { isPrivateAddress, looksParked, readFacts, robotsAllows, verdict, type Checked } from '@/scripts/seeding/site'

// National seeding tools (ticket 507): what may go live, and what never leaves
// the source file.

const nyc = SOURCES.find((s) => s.key === 'nyc-sbs')!
const record = {
  account_number: '42',
  vendor_formal_name: 'QUILLFEATHER HOLDINGS LLC',
  vendor_dba: 'Sunny Side Bakery',
  first_name: 'Zebulina',
  last_name: 'Quillfeather',
  telephone: '718-555-0142',
  cert_renewal_date: '2030-01-31T00:00:00.000',
  address1: '77 Hidden Home Lane',
  city: 'Brooklyn',
  state: 'NY',
  zip: '11216',
  website: 'www.sunnyside.example',
  id6_digit_naics_code: '311811',
  naics_title: 'Retail Bakeries',
}
const lead: Lead = { source: 'nyc-sbs', ...nyc.toLead(record) }
const html = '<title>Sunny Side Bakery</title><p>Sunny Side Bakery, 12-14 Fulton Street, Brooklyn NY 11216. Call (718) 555-0142. Baking since 2015.' + ' Fresh bread and cakes every morning.'.repeat(20) + '</p>'
const checked = (over: Partial<Checked> = {}): Checked => {
  const site = readFacts(lead, [{ url: 'https://sunnyside.example/?v=1', body: html }])
  return { ...lead, city_slug: 'new-york-ny', source_page: nyc.page, checked_on: '2026-12-31', already: null, site, ...verdict(site), ...over }
}
const copy: Copy = {
  name: 'Sunny Side Bakery', category: 'bakeries-pastry-shops', location: 'physical', cta: 'visit', town: 'Brooklyn',
  street: '1214 Fulton St', zip: '11216', phone: '(718) 555-0142', founded: 2015,
  tagline: 'Bread and cakes on Fulton Street.', description: 'A Brooklyn bakery.',
}

describe('private details stay in the source file', () => {
  it('never carries the owner, the legal name or the filed address into a row or the sheet', () => {
    expect(JSON.stringify(lead)).not.toMatch(/zebulina|hidden home/i)
    const row = toRow(checked(), copy, new Set())
    expect(`${JSON.stringify(row)}${reviewCsv([row])}`).not.toMatch(/zebulina|quillfeather|hidden home/i)
  })
  it('refuses a phone, street or year the business does not show', () => {
    expect(rowProblems(checked(), copy, '2026-12-31')).toEqual([])
    const wrong = { ...copy, phone: '718-555-0199', street: '77 Hidden Home Lane', founded: 1999 }
    expect(rowProblems(checked(), wrong, '2026-12-31')).toHaveLength(3)
  })
})

describe('the other government lists', () => {
  const from = (key: string, r: Record<string, string>): Lead => {
    const list = SOURCES.find((x) => x.key === key)!
    return { source: key, ...list.toLead(r) }
  }
  it('keeps contact names, emails and filed addresses out of a lead', () => {
    const leads = [
      from('delaware', { certificatenumber: 'DE1', name: 'Quill LLC dba Sunny Side', city: 'DOVER', state: 'Delaware', zipcode: '19901', email: 'zebulina@sunnyside.example', contactname: 'Zebulina Fox', address: '77 Hidden Home Lane' }),
      from('cincinnati', { business_name: 'Sunny Side', city: 'Cincinnati', state: 'OH', website: 'sunnyside.example', contact_name: 'Zebulina Fox', email: 'zebulina@sunnyside.example', address: '77 Hidden Home Lane' }),
      from('norfolk', { certification_number: '7', company_name: 'Quill LLC', dba: 'Sunny Side', city: 'NORFOLK', state: 'VA', business_website: 'sunnyside.example', contact_name: 'Zebulina Fox', address_line_1: '77 Hidden Home Lane', certification_expiration_date: '2028-02-01T00:00:00.000' }),
    ]
    expect(JSON.stringify(leads)).not.toMatch(/zebulina|hidden home/i)
    expect(leads.map((l) => [l.name, l.state])).toEqual([['Sunny Side', 'DE'], ['Sunny Side', 'OH'], ['Sunny Side', 'VA']])
    expect(leads[2]!.certified_until).toBe('2028-02-01')
  })
  it('reads a website from a business email, never from a mail service', () => {
    expect(emailSite('hi@sunnyside.example')).toContain('sunnyside.example')
    for (const mail of ['a@gmail.com', 'a@yahoo.com', '', undefined]) expect(emailSite(mail)).toBeNull()
  })
})

describe('what may go live', () => {
  it('lets a person match a site by hand, but never a parked one', () => {
    const unsure = checked({ verdict: 'unsure', why: 'thin' })
    const seen = { ...copy, match: 'it carries the listed name and bread' }
    expect(rowProblems(unsure, seen, '2026-12-31')).toEqual([])
    expect(rowProblems(unsure, { ...copy, match: '  ' }, '2026-12-31')).toHaveLength(1)
    expect(rowProblems({ ...unsure, site: { ...unsure.site!, parked: true } }, seen, '2026-12-31')).not.toEqual([])
    expect(toRow(unsure, seen, new Set())._verified.note).toContain('it carries the listed name and bread.')
  })
  it('uses the state of the public address when it differs from the record', () => {
    const row = toRow(checked({ state: 'NJ', city_slug: null }), { ...copy, town: 'New York', state: 'NY' }, new Set())
    expect([row.state, row.city_slug]).toEqual(['NY', 'new-york-ny'])
  })
  it('stops expired, unchecked and possibly listed businesses', () => {
    expect(rowProblems(checked({ certified_until: '2026-12-30' }), copy, '2026-12-31')).toHaveLength(1)
    expect(rowProblems(checked({ verdict: 'unsure', why: 'thin' }), copy, '2026-12-31')).toHaveLength(1)
    expect(rowProblems(checked({ already: 'sunny (same phone, different name)' }), copy, '2026-12-31')).toHaveLength(1)
  })
  it('reads certification dates and drops repeats', () => {
    expect(certifiedUntil('2030-01-31T00:00:00.000')).toBe('2030-01-31')
    expect(dropRepeats([lead, { ...lead, record_id: '43' }])).toHaveLength(1)
  })
  it('spots a Page we already have by its website', () => {
    const page = { slug: 'ssb', name: 'SSB', city_text: 'Queens', state: 'NY', website_url: 'http://sunnyside.example/home', phone: null }
    expect(findExisting(lead, [page])?.kind).toBe('same')
  })
  it('turns away parked sites and sites that are not theirs', () => {
    expect(looksParked('<title>sunnyside.example</title><p>This domain is for sale</p>')).toBe(true)
    const other = readFacts(lead, [{ url: 'https://x.example/', body: `<p>${'Plumbing supplies in Ohio. '.repeat(40)}</p>` }])
    expect(verdict(other).verdict).not.toBe('ready')
  })
  it('follows robots.txt and never calls private addresses', () => {
    expect(robotsAllows('User-agent: *\nDisallow: /', '/')).toBe(false)
    expect(robotsAllows('User-agent: *\nDisallow: /admin', '/')).toBe(true)
    for (const ip of ['127.0.0.1', '10.0.0.4', '169.254.169.254', '192.168.1.1', '::1']) expect(isPrivateAddress(ip), ip).toBe(true)
    expect(isPrivateAddress('8.8.8.8')).toBe(false)
  })
})

describe('places and links', () => {
  it('joins the boroughs to New York and leaves other towns alone', () => {
    expect(townLabel('ST. ALBANS', 'NY', '11412')).toBe('Queens')
    expect(cityFor('Queens', 'NY', '11412')).toBe('new-york-ny')
    expect(cityFor('Norfolk', 'VA', '23510')).toBeNull()
  })
  it('adds the town, then a number, when a slug is taken', () => {
    expect(slugFor("Mama's Kitchen", 'Bronx', new Set())).toBe('mamas-kitchen')
    expect(slugFor("Mama's Kitchen", 'Bronx', new Set(['mamas-kitchen', 'mamas-kitchen-bronx']))).toBe('mamas-kitchen-bronx-2')
  })
  it('takes a map pin only when house number and ZIP match', () => {
    const answer = { result: { addressMatches: [{ matchedAddress: '1214 FULTON ST, BROOKLYN, NY, 11216', coordinates: { x: -73.95, y: 40.68 } }] } }
    expect(pinFrom(answer, copy)).toEqual([40.68, -73.95])
    expect(pinFrom(answer, { ...copy, zip: '11238' })).toBeNull()
    expect(pinFrom({ result: { addressMatches: [] } }, copy)).toBeNull()
    const queens = { result: { addressMatches: [{ matchedAddress: '98-53 63RD RD, REGO PARK, NY, 11374', coordinates: { x: -73.85, y: 40.73 } }] } }
    expect(pinFrom(queens, { street: '98-53 63rd Rd 2nd Fl', zip: '11374' })).toEqual([40.73, -73.85])
    expect(pinFrom(queens, { street: '98-55 63rd Rd', zip: '11374' })).toBeNull()
  })
  it('drops tracking from websites and will not take a social page as one', () => {
    expect(toRow(checked(), copy, new Set()).website_url).toBe('https://sunnyside.example')
    expect(ownWebsite('https://www.instagram.com/sunny')).toBeNull()
  })
  it('keeps spreadsheet formulas out of the sheet', () => {
    const row = { ...toRow(checked(), copy, new Set()), name: '=HYPERLINK("x")' }
    expect(reviewCsv([row])).toContain('"\'=HYPERLINK(""x"")"')
  })
})

describe('undoing a batch', () => {
  const page = { owner_user_id: null, claim_id: null, trust_tier: 'unclaimed', last_edited_by_owner_at: null, last_admin_updated_at: null, review_count: 0 }
  it('leaves claimed, edited and reviewed pages alone', () => {
    expect(keepReason(page, 0)).toBeNull()
    expect(keepReason(page, 1)).toMatch(/claim/)
    expect(keepReason({ ...page, owner_user_id: 'u' }, 0)).toBe('claimed')
    expect(keepReason({ ...page, last_admin_updated_at: '2027-01-02' }, 0)).toBe('edited since')
    expect(keepReason({ ...page, review_count: 1 }, 0)).toBe('has reviews')
  })
})

describe('the New York pilot file', () => {
  const rows = JSON.parse(readFileSync('scripts/data/national/nyc-1.json', 'utf8')) as SeedRow[]
  it('passes the seeder checks', () => {
    const own = (slugs: string[]) => Object.fromEntries(slugs.map((s) => [s, s]))
    expect(batchProblems(rows, { cities: own(SEED_CITIES.map((c) => c.slug)), categories: own(Object.keys(CATEGORY_KEYWORDS)) })).toEqual([])
    expect(rows).toHaveLength(100)
    expect(rows.every((r) => r.city_slug === 'new-york-ny')).toBe(true)
  })
  it('gives every button a real place to go', () => {
    expect(rows.filter((r) => (r.cta_type === 'call' ? !r.phone : r.cta_url !== r.website_url)).map((r) => r.name)).toEqual([])
  })
  it('puts every pin inside New York City', () => {
    const pins = rows.filter((r) => r.lat !== null)
    expect(pins.length).toBeGreaterThan(30)
    expect(pins.filter((r) => r.lat! < 40.49 || r.lat! > 40.92 || r.lng! < -74.26 || r.lng! > -73.7).map((r) => r.name)).toEqual([])
  })
  it('shows a street only for places people can walk into', () => {
    expect(rows.filter((r) => r.address_line_1 && r.location_type !== 'physical').map((r) => r.name)).toEqual([])
  })
})

describe("the shoppers' picks file", () => {
  const read = (f: string) => JSON.parse(readFileSync(`scripts/data/national/${f}.json`, 'utf8')) as SeedRow[]
  const rows = read('shoppers-2')
  it('passes the seeder checks and stays under 250 Pages', () => {
    const own = (slugs: string[]) => Object.fromEntries(slugs.map((s) => [s, s]))
    expect(batchProblems(rows, { cities: own(SEED_CITIES.map((c) => c.slug)), categories: own(Object.keys(CATEGORY_KEYWORDS)) })).toEqual([])
    expect(rows.length).toBeLessThanOrEqual(250)
  })
  it('refuses a button the database does not take', () => {
    const wrong = [{ ...rows[0]!, cta_type: 'reserve' }]
    const all = { cities: {}, categories: { [rows[0]!.category_slug]: 'x' } }
    expect(batchProblems(wrong, all)).toEqual([expect.stringContaining('unknown button reserve')])
  })
  it('shares no link or website with the pilot', () => {
    const pilot = read('nyc-1')
    const seen = new Set(pilot.flatMap((r) => [r.slug, r.website_url]))
    expect(rows.filter((r) => seen.has(r.slug) || seen.has(r.website_url)).map((r) => r.name)).toEqual([])
  })
  it('gives every Page a town, a state and a button that works', () => {
    expect(rows.filter((r) => !r.city_text || !/^[A-Z]{2}$/.test(r.state ?? '')).map((r) => r.name)).toEqual([])
    expect(rows.filter((r) => (r.cta_type === 'call' ? !r.phone : r.cta_url !== r.website_url)).map((r) => r.name)).toEqual([])
    expect(rows.filter((r) => r.address_line_1 && r.location_type !== 'physical').map((r) => r.name)).toEqual([])
  })
})

describe('a business no government list names', () => {
  const finding: Finding = {
    name: 'Sunny Side Dental', kind: 'dentist', town: 'Brooklyn', state: 'NY', zip: '11216', website: 'https://sunnyside.example',
    owned_url: 'https://news.example/a', owned_quote: 'the Black-owned dental office on Fulton Street',
    owner_url: 'https://sunnyside.example/about', owner_quote: 'Dr. Zebulina Quillfeather opened Sunny Side Dental',
    active_url: 'https://news.example/a', active_quote: 'Published March 3, 2026', npi: '1234567890', medical: true,
  }
  const news = 'Published March 3, 2026. Meet the Black\u2011owned dental office on Fulton Street.'
  const pages = { owned: news, owner: 'Dr. Zebulina Quillfeather opened Sunny Side Dental in 2015.', active: news }

  it('passes when every quote is on its page', () => {
    expect(proofProblems(finding, pages, true)).toEqual([])
    const short = { ...finding, active_quote: 'May 3, 2026' }
    expect(proofProblems(short, { ...pages, active: 'Posted May 3, 2026.' }, true)).toEqual([])
  })
  it('fails when the words are missing, too short or on a page we could not read', () => {
    expect(proofProblems(finding, { ...pages, owned: 'A dental office.' }, true)).toHaveLength(1)
    expect(proofProblems({ ...finding, owner_quote: 'Dr.' }, pages, true)).toHaveLength(1)
    expect(proofProblems(finding, { ...pages, owner: null }, true)).toEqual(['could not read the owner page'])
    expect(proofProblems({ ...finding, read_by_hand: ['owner'] }, { ...pages, owner: null }, true)).toEqual([])
  })
  it('takes "owned by African Americans"', () => {
    const plural = { ...finding, owned_quote: 'predominantly owned by African Americans' }
    expect(proofProblems(plural, { ...pages, owned: plural.owned_quote }, true)).toEqual([])
  })
  it('does not take minority-owned, an old date or an inactive clinician', () => {
    const minority = { ...finding, owned_quote: 'a minority-owned dental office' }
    expect(proofProblems(minority, { ...pages, owned: minority.owned_quote }, true)).toEqual(['nothing says Black-owned in words'])
    const old = { ...finding, active_quote: 'Published March 3, 2024' }
    expect(proofProblems(old, { ...pages, active: old.active_quote }, true)).toEqual(['no 2025, 2026 or 2027 date'])
    const next = { ...finding, active_quote: 'Published January 3, 2027' }
    expect(proofProblems(next, { ...pages, active: next.active_quote }, true)).toEqual([])
    expect(proofProblems(finding, pages, false)).toEqual(['the owner is not active in the clinician registry'])
    expect(proofProblems({ ...finding, medical: false }, pages, false)).toEqual([])
  })
  it('says where the proof is without naming the owner', () => {
    const proof = { owned_url: finding.owned_url, owned_by: 'news' as const, active_url: finding.active_url, active_year: '2026', npi: true }
    const row = toRow(checked({ source: 'web', record_id: 'sunnyside.example', proof }), copy, new Set())
    expect(row._verified.sources).toEqual(['https://news.example/a', expect.stringContaining('sunnyside.example')])
    expect(row._verified.note).toMatch(/a news article says so\. Active in 2026/)
    const told = toRow(checked({ source: 'web', record_id: 'sunnyside.example', proof: { ...proof, owned_by: 'owner' } }), copy, new Set())
    expect(told._verified.note).toMatch(/the owner says so in an interview/)
    expect(JSON.stringify(row)).not.toMatch(/quillfeather/i)
  })

  it('takes a college or credit union on the federal list, and only then (ticket 509)', () => {
    const empty = { owned: null, owner: null, active: null }
    const union: Finding = { ...finding, medical: false, npi: null, owned_quote: '', owner_quote: '', active_quote: '', institution: 'credit_union', federal_id: '24' }
    expect(proofProblems(union, empty, false, true)).toEqual([])
    expect(proofProblems(union, empty, false)).toEqual(['not on the federal list'])
    const college: Finding = { ...union, institution: 'college' }
    expect(proofProblems(college, empty, false, true)).toEqual(['could not read the active page', 'no 2025, 2026 or 2027 date'])
    expect(proofProblems({ ...college, active_quote: 'Fall 2026 classes' }, { ...empty, active: 'Fall 2026 classes begin' }, false, true)).toEqual([])
  })
  it('makes a museum or nonprofit say Black in words, and prove it is run for the public', () => {
    const museum: Finding = { ...finding, medical: false, npi: null, owned_quote: 'honors Black history on Fulton Street', owner_quote: '"name":"Sunny Side Museum"', institution: 'nonprofit' }
    const read = { owned: 'It honors Black history on Fulton Street.', owner: '{"name":"Sunny Side Museum","subsection_code":3}', active: news }
    expect(proofProblems(museum, read, false)).toEqual([])
    expect(proofProblems({ ...museum, owned_quote: 'honors local history' }, { ...read, owned: 'It honors local history.' }, false)).toEqual(['nothing says Black in words'])
    expect(proofProblems(museum, { ...read, owner: '{}' }, false)).toEqual(['the owner words are not on its page'])
  })
  it('labels an institution, says why, and leaves every other business Black-owned', () => {
    const proof = { owned_url: finding.owned_url, owned_by: 'site' as const, active_url: finding.active_url, active_year: '2026', npi: false }
    const make = (p: Checked['proof']) => toRow(checked({ source: 'web', record_id: 'sunnyside.example', proof: p }), copy, new Set())
    expect(make(proof).ownership_label).toBe('black_owned')
    const museum = make({ ...proof, institution: 'nonprofit' })
    expect(museum.ownership_label).toBe('black_institution')
    expect(museum._verified.note).toMatch(/IRS lists it as a nonprofit, and its own words say it is Black-led or devoted.*Active in 2026/)
    const college = make({ ...proof, institution: 'college' })
    expect(college._verified.note).toMatch(/historically Black college or university\. Active in 2026/)
    expect(college._verified.note).not.toMatch(/own words/)
    expect(make({ ...proof, institution: 'credit_union', active_year: '' })._verified.note).toMatch(/Black American credit union\. On this year's list/)
  })
})
