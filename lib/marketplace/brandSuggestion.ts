// Ticket 216: Suggest a Brand, from an empty department page. No new table:
// a suggestion is a row in problem_reports (the inbox /admin/feedback reads),
// with the department page as its page_path and a body that starts "Brand
// suggestion", so the founder can tell it from a problem report at a glance.
// Client-safe: the form and the server action both read these.

import { z } from 'zod'

import { PROBLEM_REPORT_MAX } from '@/lib/feedback/problem-report'

import { isProductDepartment, type ProductDepartment } from './departments'

export const BRAND_NAME_MAX = 120
export const BRAND_LINK_MAX = 300
export const BRAND_NOTE_MAX = 500

/** The first line of every suggestion's body. */
export const BRAND_SUGGESTION_PREFIX = 'Brand suggestion'

/** "shop.com/x" → "https://shop.com/x"; anything not http(s) fails. */
function normaliseLink(raw: string): string | null {
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`
  try {
    const url = new URL(withScheme)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
    if (!url.hostname.includes('.')) return null
    return url.toString()
  } catch {
    return null
  }
}

export const brandSuggestionSchema = z.object({
  department: z.string().refine(isProductDepartment, 'Pick a department.'),
  brand_name: z
    .string()
    .trim()
    .min(2, 'Add the brand’s name.')
    .max(BRAND_NAME_MAX, `Keep the name under ${BRAND_NAME_MAX} characters.`),
  link: z
    .string()
    .trim()
    .min(1, 'Add a link to the brand’s site or page.')
    .max(BRAND_LINK_MAX, `Keep the link under ${BRAND_LINK_MAX} characters.`)
    .transform((v, ctx) => {
      const url = normaliseLink(v)
      if (!url) {
        ctx.addIssue({ code: 'custom', message: 'That link doesn’t look right. Try the brand’s web address.' })
        return z.NEVER
      }
      return url
    }),
  note: z
    .string()
    .trim()
    .max(BRAND_NOTE_MAX, `Keep the note under ${BRAND_NOTE_MAX} characters.`)
    .optional()
    .transform((v) => (v ? v : null)),
})

export type BrandSuggestion = z.infer<typeof brandSuggestionSchema> & { department: ProductDepartment }

/** The problem_reports body: four short lines, within the table's 1000. */
export function brandSuggestionBody(s: { brand_name: string; link: string; note: string | null }): string {
  const lines = [BRAND_SUGGESTION_PREFIX, `Brand: ${s.brand_name}`, `Link: ${s.link}`]
  if (s.note) lines.push(`Note: ${s.note}`)
  return lines.join('\n').slice(0, PROBLEM_REPORT_MAX)
}

/** The department page's path, stored as the report's page_path. */
export function departmentPath(department: ProductDepartment): string {
  return `/marketplace/d/${department}`
}

// ─── Suggest a Store (ticket 217) ────────────────────────────────────────────
// From a product page with no stores reported. Same inbox, page_path is the
// product page, body starts "Store suggestion".

export const STORE_NAME_MAX = 120
export const STORE_WHERE_MAX = 200

/** The first line of every store suggestion's body. */
export const STORE_SUGGESTION_PREFIX = 'Store suggestion'

export const storeSuggestionSchema = z.object({
  // Empty from the Shop home's Find It Near You (405): a store for no one product.
  product_slug: z
    .string()
    .trim()
    .regex(/^(?:[a-z0-9][a-z0-9-]{0,199})?$/, 'Please reload the page and try again.')
    .transform((v) => (v ? v : null)),
  store_name: z
    .string()
    .trim()
    .min(2, 'Add the store’s name.')
    .max(STORE_NAME_MAX, `Keep the name under ${STORE_NAME_MAX} characters.`),
  where: z
    .string()
    .trim()
    .min(2, 'Add the street or the city.')
    .max(STORE_WHERE_MAX, `Keep it under ${STORE_WHERE_MAX} characters.`),
  note: z
    .string()
    .trim()
    .max(BRAND_NOTE_MAX, `Keep the note under ${BRAND_NOTE_MAX} characters.`)
    .optional()
    .transform((v) => (v ? v : null)),
})

export type StoreSuggestion = z.infer<typeof storeSuggestionSchema>

/** The problem_reports body for a store suggestion. */
export function storeSuggestionBody(s: { product_name: string | null; store_name: string; where: string; note: string | null }): string {
  const lines = [
    STORE_SUGGESTION_PREFIX,
    s.product_name ? `Product: ${s.product_name}` : 'From: Shop Home, Find It Near You',
    `Store: ${s.store_name}`,
    `Where: ${s.where}`,
  ]
  if (s.note) lines.push(`Note: ${s.note}`)
  return lines.join('\n').slice(0, PROBLEM_REPORT_MAX)
}
