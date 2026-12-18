import { beforeEach, describe, expect, it, vi } from 'vitest'

// Ticket 396: the import reads up to four more pages on the owner's site.
// pickMorePages and mergeFindings are pure; readMorePages and readSiteFor are
// run against a mocked fetcher.

const h = vi.hoisted(() => ({
  // URL → response or error. Anything missing is a 404.
  responses: {} as Record<string, { body: string; contentType?: string; url?: string } | Error>,
  fetched: [] as string[],
}))

vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'x-forwarded-for': '203.0.113.9' }) }))
vi.mock('@/lib/security/rate-limit', async (orig) => {
  const real = await orig<typeof import('@/lib/security/rate-limit')>()
  return { ...real, checkRateLimit: async () => true }
})
vi.mock('@/lib/import/safe-fetch', async (orig) => {
  const real = await orig<typeof import('@/lib/import/safe-fetch')>()
  return {
    ...real,
    safeFetch: async (url: string) => {
      h.fetched.push(url)
      const res = h.responses[url]
      if (res instanceof Error) throw res
      if (!res) throw new real.SafeFetchError('not_found', 'missing')
      return {
        url: res.url ?? url,
        status: 200,
        contentType: res.contentType ?? 'text/html',
        body: Buffer.from(res.body),
      }
    },
  }
})

const { MAX_MORE_PAGES, MAX_MERGED_SITE_TEXT, mergeFindings, pickMorePages } = await import('@/lib/import/morePages')
const { MAX_MERGED_PHOTO_CANDIDATES } = await import('@/lib/import/limits')
const { readMorePages, readSiteFor } = await import('@/lib/import/siteImportCore')
const { readSite } = await import('@/lib/import/read-site')
type SiteFindings = import('@/lib/import/read-site').SiteFindings

const HOME = 'https://glowsalon.com/'

function nav(links: string): string {
  return `<!doctype html><html><head><title>Glow Salon</title></head><body><nav>${links}</nav></body></html>`
}

function findings(over: Partial<SiteFindings> = {}): SiteFindings {
  return {
    sourceHost: 'glowsalon.com',
    isLinkInBio: false,
    name: null,
    nameOptions: [],
    about: null,
    phones: [],
    emails: [],
    address: null,
    hours: null,
    socials: {},
    website: null,
    photos: [],
    suggestedLogo: null,
    suggestedCover: null,
    siteText: null,
    ...over,
  }
}

function photo(url: string) {
  return { url, kind: 'photo' as const, width: 800, alt: null }
}

beforeEach(() => {
  h.responses = {}
  h.fetched = []
})

describe('pickMorePages', () => {
  it('picks pages by address or link text, best first, one per kind', () => {
    const html = nav(`
      <a href="/contact-us">Get in Touch</a>
      <a href="/our-story">Our Story</a>
      <a href="/services">Services</a>
      <a href="/treatments">Treatments</a>
      <a href="/p/2">Menu</a>
    `)
    expect(pickMorePages(html, HOME)).toEqual([
      { url: 'https://glowsalon.com/services', kind: 'services' },
      { url: 'https://glowsalon.com/p/2', kind: 'menu' },
      { url: 'https://glowsalon.com/our-story', kind: 'about' },
      { url: 'https://glowsalon.com/contact-us', kind: 'contact' },
    ])
  })

  it(`stops at ${MAX_MORE_PAGES}, dropping the lowest kinds`, () => {
    const html = nav(`
      <a href="/book">Book</a><a href="/faq">FAQ</a><a href="/contact">Contact</a>
      <a href="/hours">Hours</a><a href="/about">About</a><a href="/pricing">Pricing</a>
    `)
    expect(pickMorePages(html, HOME).map((p) => p.kind)).toEqual(['pricing', 'about', 'hours', 'contact'])
    expect(pickMorePages(html, HOME, 2)).toHaveLength(2)
  })

  it('stays on the same site, www or not, and keeps the page protocol', () => {
    const html = nav(`
      <a href="https://www.glowsalon.com/about">About</a>
      <a href="https://booksy.com/glow/services">Services</a>
      <a href="http://glowsalon.com/menu">Menu</a>
    `)
    expect(pickMorePages(html, HOME)).toEqual([
      { url: 'https://glowsalon.com/menu', kind: 'menu' },
      { url: 'https://www.glowsalon.com/about', kind: 'about' },
    ])
  })

  it('skips the home page, this page, files, private pages and non-web links', () => {
    const html = nav(`
      <a href="/">Services</a>
      <a href="/about/">About</a>
      <a href="/menu.pdf">Menu</a>
      <a href="/account/services">Services</a>
      <a href="/privacy">Privacy Questions</a>
      <a href="mailto:hi@glowsalon.com">Contact</a>
      <a href="#faq">FAQ</a>
    `)
    expect(pickMorePages(html, 'https://glowsalon.com/about')).toEqual([])
  })

  it('drops the hash and returns nothing for a bad page address', () => {
    expect(pickMorePages(nav('<a href="/services#top">Services</a>'), HOME)).toEqual([
      { url: 'https://glowsalon.com/services', kind: 'services' },
    ])
    expect(pickMorePages(nav('<a href="/services">Services</a>'), 'not a url')).toEqual([])
  })
})

describe('mergeFindings', () => {
  it('returns the home findings untouched when nothing else was read', () => {
    const home = findings({ name: 'Glow' })
    expect(mergeFindings(home, [])).toBe(home)
  })

  it('lets the pasted page win single values and fills what it lacks', () => {
    const home = findings({ name: 'Glow Salon', about: null, suggestedLogo: 'https://glowsalon.com/logo.png' })
    const about = findings({
      name: 'About Glow',
      about: 'Braids and natural hair care since 2015.',
      suggestedLogo: 'https://glowsalon.com/other.png',
      hours: { mon: [{ open: '09:00', close: '17:00' }] } as unknown as SiteFindings['hours'],
    })
    const out = mergeFindings(home, [{ kind: 'about', findings: about }])
    expect(out.name).toBe('Glow Salon')
    expect(out.about).toBe('Braids and natural hair care since 2015.')
    expect(out.suggestedLogo).toBe('https://glowsalon.com/logo.png')
    expect(out.hours).toEqual(about.hours)
    expect(home.about).toBeNull()
  })

  it('unions phones, emails and socials, pasted page first', () => {
    const home = findings({ phones: ['+14045550123'], emails: [], socials: { instagram: 'https://instagram.com/glow' } })
    const contact = findings({
      phones: ['+14045550123', '+14045550999'],
      emails: ['hi@glowsalon.com'],
      socials: { instagram: 'https://instagram.com/other', facebook: 'https://facebook.com/glow' },
    })
    const out = mergeFindings(home, [{ kind: 'contact', findings: contact }])
    expect(out.phones).toEqual(['+14045550123', '+14045550999'])
    expect(out.emails).toEqual(['hi@glowsalon.com'])
    expect(out.socials).toEqual({ instagram: 'https://instagram.com/glow', facebook: 'https://facebook.com/glow' })
    expect(home.phones).toEqual(['+14045550123'])
  })

  it(`de-duplicates photos by host and path and caps them at ${MAX_MERGED_PHOTO_CANDIDATES}`, () => {
    const home = findings({ photos: [photo('https://glowsalon.com/a.jpg')] })
    const more = findings({
      photos: [
        photo('https://www.glowsalon.com/a.jpg'),
        ...Array.from({ length: 50 }, (_, i) => photo(`https://glowsalon.com/p${i}.jpg`)),
      ],
    })
    const out = mergeFindings(home, [{ kind: 'services', findings: more }])
    expect(out.photos).toHaveLength(MAX_MERGED_PHOTO_CANDIDATES)
    expect(out.photos[0]?.url).toBe('https://glowsalon.com/a.jpg')
    expect(out.photos[1]?.url).toBe('https://glowsalon.com/p0.jpg')
  })

  it('labels each page in the combined text and caps it', () => {
    const out = mergeFindings(findings({ siteText: 'Welcome in.' }), [
      { kind: 'services', findings: findings({ siteText: 'Silk press $85' }) },
      { kind: 'faq', findings: findings({ siteText: null }) },
    ])
    expect(out.siteText).toBe('## Home\nWelcome in.\n\n## Services\nSilk press $85')

    const long = mergeFindings(findings({ siteText: 'x'.repeat(4000) }), [
      { kind: 'menu', findings: findings({ siteText: 'y'.repeat(4000) }) },
      { kind: 'about', findings: findings({ siteText: 'z'.repeat(4000) }) },
      { kind: 'hours', findings: findings({ siteText: 'w'.repeat(4000) }) },
    ])
    expect(long.siteText).toHaveLength(MAX_MERGED_SITE_TEXT)
  })
})

describe('readMorePages', () => {
  const SERVICES = { url: 'https://glowsalon.com/services', kind: 'services' }
  const ABOUT = { url: 'https://glowsalon.com/about', kind: 'about' }
  const PAGE = '<html><body><main><h1>Services</h1><p>Silk press and trims, by appointment, every day but Monday.</p></main></body></html>'

  it('reads each page and returns its findings', async () => {
    h.responses[SERVICES.url] = { body: PAGE }
    h.responses[ABOUT.url] = { body: PAGE }
    const read = await readMorePages([SERVICES, ABOUT], null, Date.now() + 20_000)
    expect(read.map((r) => r.kind)).toEqual(['services', 'about'])
    expect(read[0]?.findings.siteText).toContain('Silk press')
  })

  it('leaves out pages robots.txt blocks, without fetching them', async () => {
    h.responses[SERVICES.url] = { body: PAGE }
    h.responses[ABOUT.url] = { body: PAGE }
    const read = await readMorePages([SERVICES, ABOUT], 'User-agent: *\nDisallow: /about', Date.now() + 20_000)
    expect(read.map((r) => r.kind)).toEqual(['services'])
    expect(h.fetched).toEqual([SERVICES.url])
  })

  it('starts nothing when the time budget is nearly spent', async () => {
    h.responses[SERVICES.url] = { body: PAGE }
    const read = await readMorePages([SERVICES], null, 1000, () => 0)
    expect(read).toEqual([])
    expect(h.fetched).toEqual([])
  })

  it('leaves out failures, non-HTML and redirects to another site', async () => {
    h.responses[SERVICES.url] = new Error('boom')
    h.responses[ABOUT.url] = { body: '%PDF', contentType: 'application/pdf' }
    const MENU = { url: 'https://glowsalon.com/menu', kind: 'menu' }
    h.responses[MENU.url] = { body: PAGE, url: 'https://glow.square.site/menu' }
    const FAQ = { url: 'https://glowsalon.com/faq', kind: 'faq' }
    const read = await readMorePages([SERVICES, ABOUT, MENU, FAQ], null, Date.now() + 20_000)
    expect(read).toEqual([])
  })
})

describe('readSiteFor with more pages', () => {
  const HOME_HTML = `<!doctype html><html><head><title>Glow Salon</title>
    <meta name="description" content="Natural hair care in the West End.">
    </head><body><nav><a href="/services">Services</a></nav>
    <a href="tel:+14045550123">Call us</a></body></html>`
  const SERVICES_HTML = `<html><body><main><h2>Silk Press</h2><p>From $85, with a wash and deep condition included.</p>
    <a href="mailto:book@glowsalon.com">Email</a></main></body></html>`

  beforeEach(() => {
    h.responses[HOME] = { body: HOME_HTML }
    h.responses['https://glowsalon.com/services'] = { body: SERVICES_HTML }
  })

  it('reads only the pasted page without the option', async () => {
    const res = await readSiteFor('user-1', 'glowsalon.com')
    expect(res.ok).toBe(true)
    expect(h.fetched).toEqual(['https://glowsalon.com/robots.txt', HOME])
  })

  it('merges the services page in with the option', async () => {
    const res = await readSiteFor('user-1', 'glowsalon.com', { morePages: true })
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(h.fetched).toEqual(['https://glowsalon.com/robots.txt', HOME, 'https://glowsalon.com/services'])
    expect(res.findings.emails).toContain('book@glowsalon.com')
    expect(res.findings.siteText).toContain('## Services')
    expect(res.findings.name).toBe(readSite(HOME_HTML, HOME).name)
  })

  it('checks the more pages against robots.txt', async () => {
    h.responses['https://glowsalon.com/robots.txt'] = { body: 'User-agent: *\nDisallow: /services', contentType: 'text/plain' }
    const res = await readSiteFor('user-1', 'glowsalon.com', { morePages: true })
    expect(res.ok).toBe(true)
    expect(h.fetched).not.toContain('https://glowsalon.com/services')
  })
})
