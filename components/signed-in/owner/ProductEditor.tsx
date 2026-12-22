'use client'

import { Disclosure } from '@/components/signed-in/kit/Disclosure'
import { FormSection } from '@/components/signed-in/kit/FormSection'
import type { CreateProductState } from '@/lib/actions/marketplace/createProduct'
import type { UpdateProductState } from '@/lib/actions/marketplace/updateProduct'
import { VALID_SHIPPING_OPTIONS } from '@/lib/constants/marketplace'

import {
  ChoiceField,
  EditorLayout,
  hasPhoto,
  PublishCard,
  SoldByField,
  TextField,
  useCatalogForm,
  type CatalogResult,
  type PageOption,
} from './CatalogEditorParts'

const LIST = '/dashboard/products'

const SHIPPING_WORDS: Record<(typeof VALID_SHIPPING_OPTIONS)[number], string> = {
  shipping: 'Ships Nationwide',
  pickup: 'Pickup Only',
  both: 'Shipping and Pickup',
  digital: 'Digital Delivery',
  none: 'No Shipping',
}

const FIELDS = [
  'listing_id',
  'name',
  'description',
  'cover_image_url',
  'price_cents',
  'shipping_options',
  'return_policy_note',
  'compare_at_price_cents',
  'price_display_text',
  'tags',
  'external_purchase_url',
  'status',
] as const

const MORE = ['compare_at_price_cents', 'price_display_text', 'tags', 'external_purchase_url']

export interface ProductValues {
  product_id: string
  name: string
  description: string
  price_dollars: string
  compare_price_dollars: string
  price_display_text: string
  cover_image_url: string
  tags: string
  shipping_options: string
  return_policy_note: string
  external_purchase_url: string
  status: string
}

/**
 * Ticket 425 (U14, W04, W05): Add and Edit Product on the Forms template.
 * "Sold By" for the page, "Optional" on what can wait, hints under labels, a
 * live checklist that says Done or Missing, and More Options as a disclosure
 * that opens itself when something inside needs a fix.
 */
export function ProductEditor({
  action,
  listings,
  defaultListingId = '',
  defaultValues,
  submitLabel,
}: {
  action: (prev: CreateProductState | UpdateProductState | null, formData: FormData) => Promise<CreateProductState | UpdateProductState>
  listings: PageOption[]
  defaultListingId?: string
  defaultValues?: ProductValues
  submitLabel: string
}) {
  const editing = Boolean(defaultValues)
  const { formRef, summaryRef, formAction, errors, generalError, pending, round, values: v, set, errorOf } = useCatalogForm({
    action: action as (prev: CatalogResult, formData: FormData) => Promise<CatalogResult>,
    listHref: LIST,
    fields: FIELDS,
    initial: {
      listing_id: defaultListingId,
      name: defaultValues?.name ?? '',
      description: defaultValues?.description ?? '',
      cover_image_url: defaultValues?.cover_image_url ?? '',
      price: defaultValues?.price_dollars ?? '',
      compare: defaultValues?.compare_price_dollars ?? '',
      price_display_text: defaultValues?.price_display_text ?? '',
      tags: defaultValues?.tags ?? '',
      shipping_options: defaultValues?.shipping_options ?? 'shipping',
      return_policy_note: defaultValues?.return_policy_note ?? '',
      external_purchase_url: defaultValues?.external_purchase_url ?? '',
      status: defaultValues?.status ?? 'active',
    },
  })
  const moreError = MORE.some((f) => errorOf(f))

  const items = [
    { label: 'Name', done: v.name.trim().length >= 2 },
    { label: 'Description', done: v.description.trim().length > 0 },
    { label: 'A Photo', done: hasPhoto(v.cover_image_url) },
    { label: 'Price', done: Number(v.price) > 0 || v.price_display_text.trim().length > 0 },
    { label: 'Shipping', done: v.shipping_options.length > 0 },
  ]

  return (
    <EditorLayout
      formRef={formRef}
      summaryRef={summaryRef}
      formAction={formAction}
      errors={errors}
      generalError={generalError}
      hidden={defaultValues ? { name: 'product_id', value: defaultValues.product_id } : undefined}
      aside={
        <PublishCard
          noun="product"
          items={items}
          status={v.status}
          onStatus={(s) => set('status', s)}
          statusError={errorOf('status')}
          editing={editing}
          pending={pending}
          submitLabel={submitLabel}
          listHref={LIST}
        />
      }
    >
      <FormSection id="basics" title="Basics">
        <SoldByField pages={listings} value={v.listing_id} onChange={(x) => set('listing_id', x)} error={errorOf('listing_id')} />
        <TextField
          name="name"
          label="Name"
          hint="What shoppers will search for."
          maxLength={200}
          value={v.name}
          onChange={(x) => set('name', x)}
          error={errorOf('name')}
        />
        <TextField
          name="description"
          label="Description"
          optional
          hint="What it is, what is in it and how big it is."
          rows={4}
          maxLength={2000}
          value={v.description}
          onChange={(x) => set('description', x)}
          error={errorOf('description')}
        />
      </FormSection>

      <FormSection id="photo" title="Photo">
        <TextField
          name="cover_image_url"
          label="Cover Photo Link"
          optional
          hint="A web link to the photo. It starts with https://"
          type="url"
          value={v.cover_image_url}
          onChange={(x) => set('cover_image_url', x)}
          error={errorOf('cover_image_url')}
        />
      </FormSection>

      <FormSection id="price" title="Price">
        <TextField
          name="price_cents"
          label="Price"
          optional
          hint="In dollars, before shipping."
          type="number"
          min="0.01"
          value={v.price}
          onChange={(x) => set('price', x)}
          error={errorOf('price_cents')}
        />
      </FormSection>

      <FormSection id="shipping" title="Shipping and Returns">
        <ChoiceField
          name="shipping_options"
          legend="How Shoppers Get It"
          options={VALID_SHIPPING_OPTIONS.map((o) => ({ value: o, label: SHIPPING_WORDS[o] }))}
          value={v.shipping_options}
          onChange={(x) => set('shipping_options', x)}
          error={errorOf('shipping_options')}
        />
        <TextField
          name="return_policy_note"
          label="Returns"
          optional
          hint="Your return rule in a sentence, like “Returns within 14 days.”"
          maxLength={300}
          value={v.return_policy_note}
          onChange={(x) => set('return_policy_note', x)}
          error={errorOf('return_policy_note')}
        />
      </FormSection>

      <div className="rounded-2xl border border-[#E7E6EB] bg-white px-5 py-3 md:px-6">
        {/* A new key opens it again on every submit that finds a problem inside. */}
        <Disclosure key={moreError ? `fix-${round}` : 'more'} defaultOpen={moreError}>
          <p className="font-body text-base text-charcoal">Compare-At Price, Price Words, Tags and a Shop Now Link.</p>
          <TextField
            name="compare_at_price_cents"
            label="Compare-At Price"
            optional
            hint="The price before a sale, in dollars. It must be higher than Price."
            type="number"
            min="0.01"
            value={v.compare}
            onChange={(x) => set('compare', x)}
            error={errorOf('compare_at_price_cents')}
          />
          <TextField
            name="price_display_text"
            label="Price Words"
            optional
            hint="Shown in place of Price, like “From $25.”"
            maxLength={80}
            value={v.price_display_text}
            onChange={(x) => set('price_display_text', x)}
            error={errorOf('price_display_text')}
          />
          <TextField
            name="tags"
            label="Tags"
            optional
            hint="Put a comma between them, like candles, handmade, gifts."
            value={v.tags}
            onChange={(x) => set('tags', x)}
            error={errorOf('tags')}
          />
          <TextField
            name="external_purchase_url"
            label="Shop Now Link"
            optional
            hint="Where Shop Now takes shoppers. It starts with https://"
            type="url"
            value={v.external_purchase_url}
            onChange={(x) => set('external_purchase_url', x)}
            error={errorOf('external_purchase_url')}
          />
          <div className="h-2" aria-hidden="true" />
        </Disclosure>
      </div>
    </EditorLayout>
  )
}
