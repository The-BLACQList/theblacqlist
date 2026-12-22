import type { SiteFill, SiteFillService } from '@/lib/ai/siteFill'
import type { SiteFindings } from '@/lib/import/read-site'
import { getCtaLabel, type CTAType } from '@/types'
import { importRows, type ImportOptions, type ImportRow, type PageNow } from './ownerImport'

// =============================================================================
// Ticket 398: review rows for what the fill pass found
// =============================================================================
// Pure and client-safe. Adds rows for the fields the import couldn't fill
// before 397: services and questions (each ticked on its own), tagline, main
// button, founded, price range, search title and description, and the site's
// logo as the logo. Same rules as the rows in ownerImport.ts: a field that
// already has a value starts unticked, and nothing the page already says is
// offered again.
// =============================================================================

const blank = (v: string | null | undefined): boolean => !v || !v.trim()
const norm = (v: string | null | undefined): string => (v ?? '').trim().toLowerCase().replace(/\s+/g, ' ')
const same = (a: string | null | undefined, b: string | null | undefined): boolean => norm(a) === norm(b)

/** A found service the page doesn't already have, by name (case and spacing ignored). */
export function serviceIsNew(name: string, haveNames: readonly string[]): boolean {
  return !haveNames.some((n) => same(n, name))
}

/** Ticket 401: the found services the page doesn't have yet, in site order. */
export function newFoundServices(
  found: readonly SiteFillService[],
  haveNames: readonly string[]
): SiteFillService[] {
  return found.filter((s) => serviceIsNew(s.name, haveNames))
}

/** Ticket 402: where the Category row's pick came from. */
export const CATEGORY_NOTE = 'From your products and site.'

/** Drafted rows say so, since the owner hasn't written them. */
export const DRAFTED_NOTE = 'Drafted from your site. Check it before you bring it in.'

/** The findings with the fill's hours and About where the site tagged none. */
export function withFillFindings(f: SiteFindings, fill: SiteFill | null): SiteFindings {
  if (!fill) return f
  return { ...f, hours: f.hours ?? fill.hours, about: f.about ?? fill.about }
}

function hostOf(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, '')
  } catch {
    return url
  }
}

/**
 * Every row for one read with the full fill on: the tagged rows (with the
 * fill's hours and About where the site tagged none), then the fill's rows.
 */
export function fullImportRows(
  f: SiteFindings,
  fill: SiteFill | null,
  now: PageNow,
  opts: ImportOptions
): ImportRow[] {
  const rows = importRows(withFillFindings(f, fill), now, opts)
  // An About the site didn't have was drafted.
  if (fill?.about && !f.about) {
    const at = rows.findIndex((r) => r.key === 'about')
    const about = rows[at]
    if (about) rows[at] = { ...about, note: about.note ? `${DRAFTED_NOTE} ${about.note}` : DRAFTED_NOTE }
  }
  return [...rows, ...fillRows(f, fill, now, opts)]
}

export function fillRows(f: SiteFindings, fill: SiteFill | null, now: PageNow, opts: ImportOptions): ImportRow[] {
  const rows: ImportRow[] = []
  const add = (row: Omit<ImportRow, 'defaultChecked' | 'locked' | 'note'> & { locked?: string | null; note?: string | null }) => {
    const locked = row.locked ?? null
    rows.push({ ...row, locked, note: row.note ?? null, defaultChecked: row.current === null && locked === null })
  }

  // The site's own logo, as the logo, on a page with none yet.
  const logo = f.suggestedLogo
  if (logo && /^https:\/\//i.test(logo) && !now.hasLogo) {
    add({
      key: 'logo',
      kind: 'logo',
      label: 'Logo',
      found: `Your logo from ${hostOf(logo)}`,
      current: null,
      card: 'photos',
      pairs: [],
      imageUrl: logo,
    })
  }

  if (!fill) return rows

  // Ticket 402: the category the products and site text point to. Starts
  // ticked only when the page can't stay where it is; a page the owner filed
  // already keeps its category unless they tick this.
  const category = fill.category
  if (category && opts.hasCategory !== false && category.id !== now.categoryId) {
    rows.push({
      key: 'category',
      kind: 'category',
      label: 'Category',
      found: category.name,
      current: blank(now.categoryName) ? null : (now.categoryName as string),
      card: 'basics',
      pairs: [['category_id', category.id]],
      locked: null,
      note: CATEGORY_NOTE,
      defaultChecked: !now.categoryId || now.categoryNeedsMove === true,
    })
  }

  if (fill.tagline && !same(fill.tagline, now.tagline)) {
    add({
      key: 'tagline',
      label: 'Tagline',
      found: fill.tagline,
      current: blank(now.tagline) ? null : (now.tagline as string),
      card: 'basics',
      pairs: [['tagline', fill.tagline]],
      note: DRAFTED_NOTE,
    })
  }

  // The button comes from a link on the site, never from the model.
  const button = fill.mainButton
  if (button && !(now.ctaType === button.type && same(now.ctaUrl, button.url))) {
    add({
      key: 'button',
      kind: 'button',
      label: 'Main Button',
      found: `${getCtaLabel(button.type as CTAType, null)}: ${button.url}`,
      current: blank(now.ctaType) ? null : `${getCtaLabel(now.ctaType as CTAType, null)}${now.ctaUrl ? `: ${now.ctaUrl}` : ''}`,
      card: 'main-button',
      pairs: [
        ['cta_type', button.type],
        ['cta_url', button.url],
      ],
      note: `From the ${hostOf(button.url)} link on your site.`,
    })
  }

  if (opts.hasFacts) {
    if (fill.foundedYear !== null && fill.foundedYear !== now.foundedYear) {
      add({
        key: 'founded',
        label: 'Founded',
        found: String(fill.foundedYear),
        current: now.foundedYear == null ? null : String(now.foundedYear),
        card: 'facts',
        pairs: [['founded_year', String(fill.foundedYear)]],
      })
    }
    if (fill.priceRange && fill.priceRange !== now.priceRange) {
      add({
        key: 'price',
        label: 'Price Range',
        found: fill.priceRange,
        current: blank(now.priceRange) ? null : (now.priceRange as string),
        card: 'facts',
        pairs: [['price_range', fill.priceRange]],
      })
    }
  }

  const haveServices = now.serviceNames ?? []
  fill.services.forEach((s, i) => {
    if (!serviceIsNew(s.name, haveServices)) return
    add({
      key: `service:${i}`,
      kind: 'service',
      label: 'Service',
      found: [s.priceDisplay ? `${s.name} · ${s.priceDisplay}` : s.name, s.description].filter(Boolean).join('\n'),
      current: null,
      card: 'services',
      pairs: [
        ['name', s.name],
        ['description', s.description ?? ''],
        ['price_display', s.priceDisplay ?? ''],
      ],
      note: s.description ? DRAFTED_NOTE : null,
    })
  })

  const haveQuestions = now.faqQuestions ?? []
  const room = opts.faqRoom === undefined ? null : opts.faqRoom
  let offered = 0
  fill.faqs.forEach((q, i) => {
    if (haveQuestions.some((h) => same(h, q.question))) return
    const locked =
      room === null || offered < room
        ? null
        : opts.faqNone
          ? 'Questions come with Starter.'
          : 'Your plan’s questions are full.'
    offered += 1
    add({
      key: `faq:${i}`,
      kind: 'faq',
      label: 'Question',
      found: `${q.question}\n${q.answer}`,
      current: null,
      card: 'faq',
      pairs: [
        ['question', q.question],
        ['answer', q.answer],
      ],
      locked,
      note: locked ? null : DRAFTED_NOTE,
    })
  })

  if (fill.searchTitle && !same(fill.searchTitle, now.metaTitle)) {
    add({
      key: 'search-title',
      label: 'Search Title',
      found: fill.searchTitle,
      current: blank(now.metaTitle) ? null : (now.metaTitle as string),
      card: 'google',
      pairs: [['meta_title', fill.searchTitle]],
      note: DRAFTED_NOTE,
    })
  }
  if (fill.searchDescription && !same(fill.searchDescription, now.metaDescription)) {
    add({
      key: 'search-description',
      label: 'Search Description',
      found: fill.searchDescription,
      current: blank(now.metaDescription) ? null : (now.metaDescription as string),
      card: 'google',
      pairs: [['meta_description', fill.searchDescription]],
      note: DRAFTED_NOTE,
    })
  }

  return rows
}
