'use client'

import { Disclosure } from '@/components/signed-in/kit/Disclosure'
import { FormSection } from '@/components/signed-in/kit/FormSection'
import type { CreateServiceState } from '@/lib/actions/marketplace/createService'
import type { UpdateServiceState } from '@/lib/actions/marketplace/updateService'
import { VALID_DELIVERY_MODES } from '@/lib/constants/marketplace'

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
import { DELIVERY_WORDS } from './catalogWords'

const LIST = '/dashboard/services'

const FIELDS = [
  'listing_id',
  'name',
  'description',
  'cover_image_url',
  'starting_price_cents',
  'delivery_mode',
  'booking_url',
  'duration_text',
  'price_display_text',
  'status',
] as const

const MORE = ['duration_text', 'price_display_text']

export interface ServiceValues {
  service_id: string
  name: string
  description: string
  starting_price_dollars: string
  price_display_text: string
  duration_text: string
  delivery_mode: string
  booking_url: string
  cover_image_url: string
  status: string
}

/** Ticket 425: Add and Edit Service, the same Forms template as ProductEditor. */
export function ServiceEditor({
  action,
  listings,
  defaultListingId = '',
  defaultValues,
  submitLabel,
}: {
  action: (prev: CreateServiceState | UpdateServiceState | null, formData: FormData) => Promise<CreateServiceState | UpdateServiceState>
  listings: PageOption[]
  defaultListingId?: string
  defaultValues?: ServiceValues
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
      price: defaultValues?.starting_price_dollars ?? '',
      price_display_text: defaultValues?.price_display_text ?? '',
      duration_text: defaultValues?.duration_text ?? '',
      delivery_mode: defaultValues?.delivery_mode ?? 'in_person',
      booking_url: defaultValues?.booking_url ?? '',
      status: defaultValues?.status ?? 'active',
    },
  })
  const moreError = MORE.some((f) => errorOf(f))

  const items = [
    { label: 'Name', done: v.name.trim().length >= 2 },
    { label: 'Description', done: v.description.trim().length > 0 },
    { label: 'A Photo', done: hasPhoto(v.cover_image_url) },
    { label: 'Price', done: Number(v.price) > 0 || v.price_display_text.trim().length > 0 },
    { label: 'Delivery', done: v.delivery_mode.length > 0 },
  ]

  return (
    <EditorLayout
      formRef={formRef}
      summaryRef={summaryRef}
      formAction={formAction}
      errors={errors}
      generalError={generalError}
      hidden={defaultValues ? { name: 'service_id', value: defaultValues.service_id } : undefined}
      aside={
        <PublishCard
          noun="service"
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
          hint="What customers will search for."
          maxLength={200}
          value={v.name}
          onChange={(x) => set('name', x)}
          error={errorOf('name')}
        />
        <TextField
          name="description"
          label="Description"
          optional
          hint="What is included and who it is for."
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
          name="starting_price_cents"
          label="Starting Price"
          optional
          hint="In dollars. Customers see “Starting at” before it."
          type="number"
          min="0"
          value={v.price}
          onChange={(x) => set('price', x)}
          error={errorOf('starting_price_cents')}
        />
      </FormSection>

      <FormSection id="delivery" title="Delivery and Booking">
        <ChoiceField
          name="delivery_mode"
          legend="How It Happens"
          options={VALID_DELIVERY_MODES.map((m) => ({ value: m, label: DELIVERY_WORDS[m] ?? m }))}
          value={v.delivery_mode}
          onChange={(x) => set('delivery_mode', x)}
          error={errorOf('delivery_mode')}
        />
        <TextField
          name="booking_url"
          label="Booking Link"
          optional
          hint="Where Book Now or Request Quote takes customers. It starts with https://"
          type="url"
          value={v.booking_url}
          onChange={(x) => set('booking_url', x)}
          error={errorOf('booking_url')}
        />
      </FormSection>

      <div className="rounded-2xl border border-[#E7E6EB] bg-white px-5 py-3 md:px-6">
        <Disclosure key={moreError ? `fix-${round}` : 'more'} defaultOpen={moreError}>
          <p className="font-body text-base text-charcoal">Duration and Price Words.</p>
          <TextField
            name="duration_text"
            label="Duration"
            optional
            hint="How long it takes, like “1 hour” or “Varies.”"
            maxLength={80}
            value={v.duration_text}
            onChange={(x) => set('duration_text', x)}
            error={errorOf('duration_text')}
          />
          <TextField
            name="price_display_text"
            label="Price Words"
            optional
            hint="Shown in place of Starting Price, like “Packages from $200.”"
            maxLength={80}
            value={v.price_display_text}
            onChange={(x) => set('price_display_text', x)}
            error={errorOf('price_display_text')}
          />
          <div className="h-2" aria-hidden="true" />
        </Disclosure>
      </div>
    </EditorLayout>
  )
}
