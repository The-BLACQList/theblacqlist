// Ticket 211: what an admin may save for a directory brand or product.
//
// These are the server's checks for the admin routes under
// /api/admin/directory. The database repeats the hard ones (status values, the
// price range CHECK, the department CHECK, a listed brand needs a source), so a
// bad write is refused twice.

import { z } from 'zod'

import { DEPARTMENT_TYPES, PRODUCT_DEPARTMENTS, isTypeInDepartment } from './departments'

export const DIRECTORY_STATUSES = ['draft', 'listed', 'hidden'] as const
export type DirectoryStatus = (typeof DIRECTORY_STATUSES)[number]

export const SOURCE_REQUIRED = 'SOURCE_REQUIRED'
export const SOURCE_REQUIRED_MESSAGE =
  'Add the source link and a note on where we learned this brand is Black-owned before listing it.'

const trimmed = (max: number) => z.string().trim().max(max)
const optionalText = (max: number) =>
  trimmed(max)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null))

const httpUrl = z
  .string()
  .trim()
  .max(2000)
  .refine((v) => /^https?:\/\/\S+\.\S+/.test(v), 'Enter a full link that starts with https://')

const optionalUrl = z
  .union([httpUrl, z.literal(''), z.null(), z.undefined()])
  .transform((v) => (v ? v : null))

export const brandInputSchema = z.object({
  name: trimmed(200).min(2, 'Name must be at least 2 characters.'),
  website_url: optionalUrl,
  city: optionalText(100),
  state: optionalText(50),
  description: optionalText(2000),
  logo_path: optionalText(500),
  // A draft can be saved while the source is still being found. Listing it
  // needs both, which brandSourceMissing() checks with the final status.
  source_url: z.union([httpUrl, z.literal('')]).default(''),
  source_note: trimmed(1000).default(''),
  status: z.enum(DIRECTORY_STATUSES).default('draft'),
})

export type BrandInput = z.output<typeof brandInputSchema>

/** True when a brand would be listed without a source link and note. */
export function brandSourceMissing(input: Pick<BrandInput, 'status' | 'source_url' | 'source_note'>): boolean {
  return input.status === 'listed' && (!input.source_url.trim() || !input.source_note.trim())
}

/** Dollars as typed ("4.99", "$12") to cents; NaN when it isn't a price. */
export function dollarsToCents(value: unknown): number {
  if (typeof value === 'number') return Math.round(value * 100)
  if (typeof value !== 'string') return NaN
  const clean = value.replace(/[$,\s]/g, '')
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return NaN
  return Math.round(parseFloat(clean) * 100)
}

export const productInputSchema = z
  .object({
    brand_id: z.uuid(),
    name: trimmed(200).min(2, 'Name must be at least 2 characters.'),
    description: optionalText(2000),
    image_path: optionalText(500),
    department: z.enum(PRODUCT_DEPARTMENTS, 'Pick a department.'),
    product_type: optionalText(100),
    price_low_cents: z.number().int().positive('The low price must be more than $0.'),
    price_high_cents: z.number().int().positive('The high price must be more than $0.'),
    size_text: optionalText(60),
    status: z.enum(DIRECTORY_STATUSES).default('draft'),
  })
  .superRefine((p, ctx) => {
    if (p.price_high_cents < p.price_low_cents) {
      ctx.addIssue({
        code: 'custom',
        path: ['price_high_cents'],
        message: 'The high price can’t be below the low price.',
      })
    }
    if (p.product_type && !isTypeInDepartment(p.department, p.product_type)) {
      ctx.addIssue({
        code: 'custom',
        path: ['product_type'],
        message: `Pick a type from ${DEPARTMENT_TYPES[p.department].join(', ')}.`,
      })
    }
  })

export type ProductInput = z.output<typeof productInputSchema>

/** First message per field, for the admin forms. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {}
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? 'form')
    if (!out[key]) out[key] = issue.message
  }
  return out
}

/** A URL-safe slug from a name. */
export function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80)
}
