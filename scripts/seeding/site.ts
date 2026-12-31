/**
 * National seeding (ticket 507): read a business's own website, politely, and
 * decide whether it backs up the government record.
 *
 * The addresses come from lists other people filled in, so nothing here trusts
 * them: only public hosts, only http(s), small pages, a few seconds each.
 */

import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import { nameKey } from '../../lib/admin/pageMarks'
import { matchKey, phoneKey, type Lead } from './leads'
import type { Institution } from './proof'

const AGENT = 'Mozilla/5.0 (compatible; site-check/1.0)'
const MAX_BYTES = 1_500_000
const TIMEOUT_MS = 12_000

export function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase()
    const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)
    if (mapped) return isPrivateAddress(mapped[1]!)
    return !/^[23]/.test(v)
  }
  const [a = 0, b = 0] = ip.split('.').map(Number)
  return (
    a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) ||
    (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168)
  )
}

/** The rules under "User-agent: *". The longest matching rule wins, as Google reads it. */
export function robotsAllows(robots: string, path: string): boolean {
  let applies = false
  let inRules = false
  let best = { length: -1, allow: true }
  for (const raw of robots.split(/\r?\n/)) {
    const m = raw.replace(/#.*/, '').match(/^\s*([a-z-]+)\s*:\s*(.*?)\s*$/i)
    if (!m) continue
    const key = m[1]!.toLowerCase()
    const value = m[2]!
    if (key === 'user-agent') {
      if (inRules) applies = false
      inRules = false
      if (value === '*') applies = true
    } else if (key === 'allow' || key === 'disallow') {
      inRules = true
      if (!applies || !value) continue
      const rule = new RegExp(
        '^' + value.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\?\$$/, '$')
      )
      if (rule.test(path) && value.length >= best.length)
        best = { length: value.length, allow: key === 'allow' || (value.length === best.length && best.allow) }
    }
  }
  return best.allow
}

export type Fetched = { ok: true; url: string; body: string } | { ok: false; why: string }

export async function getPage(start: string, accept = 'text/html'): Promise<Fetched> {
  let url = start
  try {
    const signal = AbortSignal.timeout(TIMEOUT_MS)
    for (let hop = 0; hop < 6; hop++) {
      const u = new URL(url)
      if (!/^https?:$/.test(u.protocol) || u.port) return { ok: false, why: 'not a web address' }
      const found = await lookup(u.hostname, { all: true })
      if (found.some((f) => isPrivateAddress(f.address))) return { ok: false, why: 'not a public host' }
      const res = await fetch(url, {
        redirect: 'manual',
        signal,
        headers: { 'user-agent': AGENT, accept: `${accept},*/*;q=0.5`, 'accept-language': 'en-US' },
      })
      const next = res.headers.get('location')
      if (res.status >= 300 && res.status < 400 && next) {
        await res.body?.cancel()
        url = new URL(next, url).toString()
        continue
      }
      if (!res.ok) {
        await res.body?.cancel()
        return { ok: false, why: `answered ${res.status}` }
      }
      const chunks: Uint8Array[] = []
      let size = 0
      for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
        chunks.push(chunk)
        size += chunk.length
        if (size > MAX_BYTES) break
      }
      return { ok: true, url, body: Buffer.concat(chunks).toString('utf8') }
    }
    return { ok: false, why: 'too many redirects' }
  } catch (err) {
    const e = err as Error & { code?: string; cause?: { code?: string } }
    return { ok: false, why: e.name === 'TimeoutError' ? 'too slow' : (e.cause?.code ?? e.code ?? e.name) }
  }
}

const ENTITY: Record<string, string> = { amp: '&', nbsp: ' ', quot: '"', apos: "'", lt: '<', gt: '>', rsquo: '’', ndash: '–', mdash: '—' }
export function toText(html: string): string {
  return html
    .replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#(x?)([0-9a-f]+);/gi, (_, x: string, n: string) => {
      const code = parseInt(n, x ? 16 : 10)
      return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : ' '
    })
    .replace(/&([a-z]+);/gi, (m, n: string) => ENTITY[n.toLowerCase()] ?? m)
    .replace(/\s+/g, ' ')
    .trim()
}

export function titleOf(html: string): string {
  return toText(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '')
}
export function metaOf(html: string, name: string): string {
  const tag = html.match(new RegExp(`<meta[^>]+(?:name|property)=["']${name}["'][^>]*>`, 'i'))?.[0]
  return toText(tag?.match(/content=(["'])([\s\S]*?)\1/i)?.[2] ?? '')
}

const PARKED =
  /domain (name )?(is |may be )?(for sale|available|parked)|buy this domain|this domain (has )?(expired|is parked)|hugedomains|sedo(parking)?\.com|parkingcrew|website (is )?(coming soon|under construction)|account (has been )?suspended|future home of|just another wordpress site|site not found|launching soon|index of \//i
export const looksParked = (html: string) => PARKED.test(`${titleOf(html)} ${toText(html).slice(0, 2500)}`)

/** Contact and about pages on the same site, where towns and owners are named. */
export function furtherPages(html: string, base: string): string[] {
  const host = new URL(base).hostname
  const found = new Map<string, string>()
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    let url: URL
    try {
      url = new URL(m[1]!, base)
    } catch {
      continue
    }
    if (url.hostname !== host || !/^https?:$/.test(url.protocol)) continue
    const words = `${url.pathname} ${toText(m[2]!)}`.toLowerCase()
    const kind = /contact|location|visit|find us/.test(words) ? 'contact' : /about|our[- ]story|founder|who we are/.test(words) ? 'about' : null
    if (kind && !found.has(kind)) found.set(kind, url.toString())
  }
  return [...found.values()]
}

const OWNED = /[^.!?]{0,110}\b(black|african[- ]american|afro[- ]?\w+|minority)[- ](and [\w-]+[- ])?(woman[- ]|women[- ]|family[- ]|veteran[- ])?(owned|led|founded)[^.!?]{0,80}/gi

export interface SiteFacts {
  url: string
  title: string
  about: string
  text: string
  has_name: boolean
  has_town: boolean
  has_phone: boolean
  parked: boolean
  thin: boolean
  /** What the site itself shows the public. The only addresses and phones we may use. */
  phones: string[]
  addresses: string[]
  instagram: string | null
  owned_words: string[]
  years: string[]
}

const STREET =
  /\b\d{1,5}(?:-\d{1,4})?\s+(?:[A-Z0-9][\w.'’]*\s+){1,5}(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr|Place|Pl|Parkway|Pkwy|Broadway|Court|Ct|Highway|Hwy|Terrace|Way|Plaza|Square)\b\.?[^<]{0,60}/g

export function readFacts(lead: Lead, pages: { url: string; body: string }[]): SiteFacts {
  const first = pages[0]!
  const text = pages.map((p) => toText(p.body)).join(' • ')
  const html = pages.map((p) => p.body).join('\n')
  const squashed = nameKey(`${titleOf(first.body)} ${metaOf(first.body, 'og:site_name')} ${text}`).replace(/ /g, '')
  const names = [lead.name, lead.legal_name ?? ''].map(matchKey).filter((k) => k.length >= 4)
  const phones = [...new Set([...text.matchAll(/\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]\d{4}\b/g)].map((m) => m[0]))]
  const flat = ` ${nameKey(text)} `
  const ig = html.match(/instagram\.com\/([a-z0-9_.]{2,30})(?=[/"'?\\])/i)?.[1]
  return {
    url: first.url,
    title: titleOf(first.body).slice(0, 160),
    about: (metaOf(first.body, 'description') || metaOf(first.body, 'og:description')).slice(0, 400),
    text: text.slice(0, 6000),
    has_name: names.some((n) => squashed.includes(n)),
    has_town: flat.includes(` ${nameKey(lead.town)} `) || (lead.zip !== null && flat.includes(` ${lead.zip.slice(0, 5)} `)),
    has_phone: lead.phone_key !== null && html.replace(/\D+/g, (s) => (s.length > 4 ? '|' : '')).includes(lead.phone_key),
    parked: pages.length > 0 && looksParked(first.body),
    thin: text.length < 400,
    phones: phones.filter((p) => phoneKey(p)).slice(0, 4),
    addresses: [...new Set([...text.matchAll(STREET)].map((m) => m[0].trim()))].slice(0, 4),
    instagram: ig && !/^(p|reel|explore|accounts|embed)$/i.test(ig) ? ig : null,
    owned_words: [...new Set([...text.matchAll(OWNED)].map((m) => m[0].trim()))].slice(0, 3),
    years: [...new Set([...text.matchAll(/\b20(25|26|27)\b/g)].map((m) => m[0]))],
  }
}

/**
 * The first pass. "ready" means a person can now read it and write the Page;
 * nothing goes live on this alone.
 */
export function verdict(f: SiteFacts): { verdict: 'ready' | 'unsure' | 'out'; why: string } {
  if (f.parked) return { verdict: 'out', why: 'parked, for sale or not built yet' }
  if (!f.has_name) return { verdict: 'unsure', why: 'the site does not carry the name' }
  if (f.thin) return { verdict: 'unsure', why: 'too little text to read' }
  if (f.has_town || f.has_phone) return { verdict: 'ready', why: f.has_town ? 'name and town match' : 'name and phone match' }
  return { verdict: 'unsure', why: 'name matches; town and phone do not show' }
}

export interface Checked extends Lead {
  city_slug: string | null
  source_page: string
  checked_on: string
  verdict: 'ready' | 'unsure' | 'out'
  why: string
  already: string | null
  site: SiteFacts | null
  /** Only for a business no government list names: what proves it instead. */
  proof?: { owned_url: string; owned_by: 'site' | 'news' | 'owner'; active_url: string; active_year: string; npi: boolean; institution?: Institution }
}

/** Reads a business's home, contact and about pages, if its robots file allows. */
export async function checkSite(lead: Lead): Promise<Pick<Checked, 'verdict' | 'why' | 'site'>> {
  const out = (why: string) => ({ verdict: 'out' as const, why, site: null })
  const start = new URL(lead.website!)
  const robots = await getPage(new URL('/robots.txt', start).toString(), 'text/plain')
  const rules = robots.ok && !/<html/i.test(robots.body) ? robots.body : ''
  if (!robotsAllows(rules, start.pathname)) return { verdict: 'unsure', why: 'the site asks not to be read', site: null }
  let home = await getPage(start.toString())
  if (!home.ok && start.protocol === 'https:' && !home.why.startsWith('answered'))
    home = await getPage(start.toString().replace('https:', 'http:'))
  // These say "no robots" or "not now", not "closed". A person looks.
  if (!home.ok && /answered (401|403|429|5\d\d)|too slow/.test(home.why))
    return { verdict: 'unsure', why: `website ${home.why}`, site: null }
  if (!home.ok) return out(`website ${home.why}`)
  const pages = [home]
  for (const url of furtherPages(home.body, home.url)) {
    if (!robotsAllows(rules, new URL(url).pathname)) continue
    await new Promise((r) => setTimeout(r, 1000))
    const more = await getPage(url)
    if (more.ok) pages.push(more)
  }
  const site = readFacts(lead, pages)
  return { ...verdict(site), site }
}
