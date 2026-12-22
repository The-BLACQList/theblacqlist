// =============================================================================
// What a seller may save for a Shop product (ticket 222)
// =============================================================================
// The product editor posts FormData. Every field the editor sends is named
// here, and the schemas are .strict(): a field the editor never sends, such as
// review_status or approved_at, is refused rather than ignored, so a seller
// can't approve their own product by adding one. Money is integer cents.
//
// Options and variants travel as JSON in two hidden fields, because a variant
// table doesn't fit flat form fields. Each is parsed and checked here too.
//
// Client-safe: no server imports, so the editor can show the same limits.
// =============================================================================

import { z } from 'zod'

import { DEPARTMENT_TYPES, PRODUCT_DEPARTMENTS, isTypeInDepartment } from './departments'
import { FRESH_FOOD_ERROR, isClosedToSellers } from './prohibited'
import { dollarsToCents } from './directorySchema'
import { PRODUCT_PHOTOS_MAX, PRODUCT_PHOTO_SLOTS, PRODUCT_STYLED_MAX } from './photoPolicy'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const uuid = z.string().regex(UUID_RE, 'Not found.')

export const OPTIONS_MAX = 2
export const OPTION_VALUES_MAX = 20
export const VARIANTS_MAX = 100
export const QUANTITY_MAX = 100_000
export const TAGS_MAX = 10
export const RETURN_DAY_PRESETS = [0, 14, 30] as const
export const PRODUCT_KINDS = ['physical', 'digital'] as const
export type ProductKind = (typeof PRODUCT_KINDS)[number]
export const SAVE_INTENTS = ['draft', 'review'] as const
export type SaveIntent = (typeof SAVE_INTENTS)[number]

const trimmed = (max: number) => z.string().trim().max(max)
const optionalText = (max: number) =>
  trimmed(max)
    .optional()
    .transform((v) => (v ? v : null))

/** "12.50", "$12" → 1250. Refuses 0, negatives and anything that isn't a price. */
const price = z
  .string()
  .trim()
  .transform((v, ctx) => {
    const cents = dollarsToCents(v)
    if (!Number.isFinite(cents) || cents <= 0) {
      ctx.addIssue({ code: 'custom', message: 'Enter a price above $0.' })
      return z.NEVER
    }
    return cents
  })

const optionalPrice = z
  .string()
  .trim()
  .optional()
  .transform((v, ctx) => {
    if (!v) return null
    const cents = dollarsToCents(v)
    if (!Number.isFinite(cents) || cents <= 0) {
      ctx.addIssue({ code: 'custom', message: 'Enter a price above $0.' })
      return z.NEVER
    }
    return cents
  })

/** Whole dollars or cents for a shipping cost; 0 is allowed. */
const shippingCost = z
  .string()
  .trim()
  .optional()
  .transform((v, ctx) => {
    if (!v) return 0
    const cents = dollarsToCents(v)
    if (!Number.isFinite(cents) || cents < 0) {
      ctx.addIssue({ code: 'custom', message: 'Enter an amount, such as 5.00.' })
      return z.NEVER
    }
    return cents
  })

const flag = z
  .enum(['1', ''])
  .optional()
  .transform((v) => v === '1')

/** A JSON field: parsed first, then checked by `schema`. */
function json<T extends z.ZodType>(schema: T) {
  return z
    .string()
    .transform((v, ctx) => {
      try {
        return JSON.parse(v) as unknown
      } catch {
        ctx.addIssue({ code: 'custom', message: 'Something went wrong. Reload the page and try again.' })
        return z.NEVER
      }
    })
    .pipe(schema)
}

export const optionSchema = z
  .object({
    name: z.string().trim().min(1, 'Name each option, such as Size.').max(30),
    values: z
      .array(z.string().trim().min(1).max(30))
      .min(1, 'Add at least 1 choice.')
      .max(OPTION_VALUES_MAX, `Up to ${OPTION_VALUES_MAX} choices per option.`),
  })
  .strict()

export const variantSchema = z
  .object({
    id: uuid.optional(),
    option1_value: z.string().trim().max(30).nullable().optional(),
    option2_value: z.string().trim().max(30).nullable().optional(),
    price,
    sku: z.string().trim().max(64).nullable().optional(),
    stock_mode: z.enum(['tracked', 'unlimited']),
    quantity: z
      .number()
      .int('Stock is a whole number.')
      .min(0, 'Stock can’t be below 0.')
      .max(QUANTITY_MAX),
    is_active: z.boolean(),
    looks_different: z.boolean(),
  })
  .strict()

export type VariantInput = z.output<typeof variantSchema>

export const productSaveSchema = z
  .object({
    listing_id: uuid,
    product_id: uuid.optional(),
    intent: z.enum(SAVE_INTENTS),
    product_kind: z.enum(PRODUCT_KINDS, 'Choose Physical or Digital.'),
    name: trimmed(200).min(2, 'Name must be at least 2 characters.'),
    description: optionalText(5000),
    department: z.enum(PRODUCT_DEPARTMENTS, 'Choose a department.'),
    product_type: z.string('Choose a type.').trim().min(1, 'Choose a type.').max(100),
    tags: trimmed(400).optional(),
    compare_at_price: optionalPrice,
    options: json(z.array(optionSchema).max(OPTIONS_MAX, `Up to ${OPTIONS_MAX} options.`)),
    variants: json(
      z.array(variantSchema).min(1, 'Add a price.').max(VARIANTS_MAX, `Up to ${VARIANTS_MAX} variants.`)
    ),
    low_stock_threshold: z
      .string()
      .trim()
      .optional()
      .transform((v, ctx) => {
        if (!v) return null
        const n = Number(v)
        if (!Number.isInteger(n) || n < 0 || n > 1000) {
          ctx.addIssue({ code: 'custom', message: 'Enter a whole number from 0 to 1000.' })
          return z.NEVER
        }
        return n
      }),
    shipping_profile_id: z.union([uuid, z.literal('new'), z.literal('')]).optional(),
    new_profile_name: optionalText(80),
    new_profile_base: shippingCost,
    new_profile_additional: shippingCost,
    new_profile_days_min: z.enum(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']).optional(),
    new_profile_days_max: z.enum(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']).optional(),
    return_policy_days: z.enum(['0', '14', '30'], 'Choose a return policy.').transform(Number),
    return_policy_note: optionalText(300),
    restricted_attest: flag,
    made_with_ai: flag,
  })
  .strict()
  .superRefine((p, ctx) => {
    if (isClosedToSellers(p.department)) {
      ctx.addIssue({ code: 'custom', path: ['department'], message: FRESH_FOOD_ERROR })
      return
    }
    if (!isTypeInDepartment(p.department, p.product_type)) {
      ctx.addIssue({
        code: 'custom',
        path: ['product_type'],
        message: `Choose a type from ${DEPARTMENT_TYPES[p.department].join(', ')}.`,
      })
    }

    // Each variant names one choice per option, from that option's list, and
    // no two variants are the same choice.
    const names = p.options.map((o) => o.name.toLowerCase())
    if (new Set(names).size !== names.length) {
      ctx.addIssue({ code: 'custom', path: ['options'], message: 'Give each option its own name.' })
    }
    const seen = new Set<string>()
    p.variants.forEach((v, i) => {
      const values = [v.option1_value ?? null, v.option2_value ?? null]
      for (let k = 0; k < OPTIONS_MAX; k++) {
        const opt = p.options[k]
        const val = values[k]
        if (opt ? !val || !opt.values.includes(val) : val) {
          ctx.addIssue({ code: 'custom', path: ['variants', i], message: 'This variant doesn’t match the options.' })
          return
        }
      }
      const key = values.join('\u0000')
      if (seen.has(key)) {
        ctx.addIssue({ code: 'custom', path: ['variants', i], message: 'This variant is listed twice.' })
      }
      seen.add(key)
      if (p.compare_at_price !== null && p.compare_at_price <= v.price) {
        ctx.addIssue({
          code: 'custom',
          path: ['compare_at_price'],
          message: 'The compare-at price must be above every variant price.',
        })
      }
    })

    if (p.product_kind === 'physical' && p.shipping_profile_id === 'new') {
      if (!p.new_profile_name) {
        ctx.addIssue({ code: 'custom', path: ['new_profile_name'], message: 'Name this shipping profile.' })
      }
      if (Number(p.new_profile_days_min ?? 1) > Number(p.new_profile_days_max ?? 3)) {
        ctx.addIssue({
          code: 'custom',
          path: ['new_profile_days_max'],
          message: 'The longest time can’t be shorter than the shortest.',
        })
      }
    }
  })

export type ProductSaveInput = z.output<typeof productSaveSchema>

/** The photo list as the editor saves it: order, slot, alt text and variant. */
export const photoListSchema = z
  .array(
    z
      .object({
        id: uuid,
        kind: z.enum(PRODUCT_PHOTO_SLOTS),
        alt: z.string().trim().max(200).nullable(),
        variant_id: uuid.nullable(),
        /** The real-photo tick, needed to move a photo into Main or Real. */
        confirmed: z.boolean(),
      })
      .strict()
  )
  .max(PRODUCT_PHOTOS_MAX, `A product can have ${PRODUCT_PHOTOS_MAX} photos.`)
  .superRefine((photos, ctx) => {
    if (photos.filter((p) => p.kind === 'styled').length > PRODUCT_STYLED_MAX) {
      ctx.addIssue({ code: 'custom', message: `A product can have ${PRODUCT_STYLED_MAX} Styled images.` })
    }
    if (photos.filter((p) => p.kind === 'main').length > 1) {
      ctx.addIssue({ code: 'custom', message: 'A product has 1 Main photo.' })
    }
    if (new Set(photos.map((p) => p.id)).size !== photos.length) {
      ctx.addIssue({ code: 'custom', message: 'A photo is listed twice.' })
    }
  })

export type PhotoListInput = z.output<typeof photoListSchema>

/** FormData → a plain object. Next adds $ACTION_ fields to a form action; they are not the seller's. */
export function formDataObject(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, value] of formData.entries()) {
    if (key.startsWith('$ACTION')) continue
    if (typeof value === 'string') out[key] = value
    else out[key] = '\u0000file'
  }
  return out
}

/** First message per field. Variant issues key as variants.<row>. */
export function productFieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {}
  for (const issue of error.issues) {
    let key = String(issue.path[0] ?? 'form')
    if (key === 'variants' && typeof issue.path[1] === 'number') key = `variants.${issue.path[1]}`
    if (issue.code === 'unrecognized_keys') key = 'form'
    if (!out[key]) out[key] = issue.code === 'unrecognized_keys' ? 'Something went wrong. Reload the page and try again.' : issue.message
  }
  return out
}

/** Comma-separated tags → a clean list. */
export function parseTags(raw: string | undefined): string[] {
  if (!raw) return []
  const tags = raw
    .split(',')
    .map((t) => t.trim().slice(0, 30))
    .filter(Boolean)
  return [...new Set(tags)].slice(0, TAGS_MAX)
}

/** A variant's name for the seller, such as "Large / Black", or "Default". */
export function variantLabel(v: { option1_value?: string | null; option2_value?: string | null }): string {
  return [v.option1_value, v.option2_value].filter(Boolean).join(' / ') || 'Default'
}
