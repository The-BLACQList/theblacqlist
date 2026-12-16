// =============================================================================
// One shape for products brought in from another store (ticket 360)
// =============================================================================
// Each source has an adapter in lib/marketplace/import/{source}.ts that turns
// its export into ImportedProduct[]. Shopify is the first. Etsy, Square or
// WooCommerce can follow through the same shape.
//
// The shape is already cut to our editor's limits (productSchema.ts): 2
// options, 20 choices per option, 100 variants, 10 tags. What had to be cut
// shows in `look`, so the owner knows to check it.
// =============================================================================

export type ImportSource = 'shopify'

/** Why a product needs a look before it can be sent for review. */
export type LookReason = 'third_option' | 'no_price' | 'no_photo'

export type ImportedOption = { name: string; values: string[] }

export type ImportedVariant = {
  /** The store's own id for the variant, or its option key when the export has none. */
  externalId: string
  option1: string | null
  option2: string | null
  /** Null when the store had 0 or no price. The owner sets it in the editor. */
  priceCents: number | null
  compareAtCents: number | null
  sku: string | null
  requiresShipping: boolean
  /** From the CSV when it has an inventory column. Null leaves stock to the owner. */
  quantity: number | null
}

export type ImportedImage = { src: string; alt: string | null }

export type ImportedProduct = {
  /** Stable across imports: the store's handle. */
  externalId: string
  handle: string
  name: string
  /** Plain text. Nothing from another store is shown as HTML. */
  description: string
  productType: string | null
  tags: string[]
  options: ImportedOption[]
  variants: ImportedVariant[]
  /** In the store's order. Only cdn.shopify.com addresses are kept. */
  images: ImportedImage[]
  kind: 'physical' | 'digital'
  /** The product's page on the store, when it came from the store link. */
  sourceUrl: string | null
  /** Draft or archived in the store. Left unticked in the checklist. */
  hiddenInStore: boolean
  look: LookReason[]
}

export const LOOK_LABELS: Record<LookReason, string> = {
  third_option: 'Has a Third Option',
  no_price: 'Needs a Price',
  no_photo: 'Needs Photos',
}
