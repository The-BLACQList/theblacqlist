import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { X } from 'lucide-react'

import { requireAdmin } from '@/lib/admin/guard'
import { createServiceClient } from '@/lib/supabase/server'
import {
  updateCollectionAction,
  removeCollectionItemAction,
  addCollectionItemAction,
  updateCollectionItemAction,
  addCollectionSectionAction,
  updateCollectionSectionAction,
  removeCollectionSectionAction,
} from '@/lib/actions/editorial/collections'
import { CollectionAdminForm } from '@/components/editorial/AdminEditorialForm'
import { DETAIL_TITLE, PANEL } from '@/components/admin/adminClasses'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import {
  KIT_DANGER,
  KIT_FIELD,
  KIT_SECONDARY,
} from '@/components/admin/refresh/buttons'
import {
  FieldLabel,
  KIT_HINT,
  KIT_INNER,
  KIT_NO_EXAMPLE,
  KIT_SLOT,
} from '@/components/admin/refresh/form'

export const metadata: Metadata = { title: 'Edit Collection' }

interface Props {
  params: Promise<{ id: string }>
}

// Server actions used directly in <form action> need the (formData) => Promise<void> shape.
function formAction<S>(action: (prev: S, fd: FormData) => Promise<S>) {
  return action.bind(null, null as S) as unknown as (formData: FormData) => Promise<void>
}

const inputCls = `h-9 border font-body focus:outline-none focus:ring-2 focus:ring-amber-gold/60 ${KIT_FIELD} ${KIT_NO_EXAMPLE}`
const textareaCls = `w-full border font-body focus:outline-none focus:ring-2 focus:ring-amber-gold/60 resize-y ${KIT_FIELD} ${KIT_NO_EXAMPLE}`

export default async function EditCollectionPage({ params }: Props) {
  await requireAdmin()
  const { id } = await params
  const serviceClient = createServiceClient()

  const { data: collection } = await serviceClient
    .from('collections')
    .select('id, title, slug, subtitle, description, body, cover_image_path, is_active')
    .eq('id', id)
    .single()

  if (!collection) notFound()

  const { data: items } = await serviceClient
    .from('collection_items')
    .select('id, display_order, headline, blurb, listings(id, name, slug, tagline)')
    .eq('collection_id', id)
    .order('display_order', { ascending: true })

  const listings = (items ?? [])
    .map((item) => ({
      itemId: item.id,
      display_order: item.display_order,
      headline: item.headline,
      blurb: item.blurb,
      ...((item.listings as {
        id: string
        name: string
        slug: string
        tagline: string | null
      } | null) ?? { id: '', name: '', slug: '', tagline: null }),
    }))
    .filter((l) => l.id)

  const { data: sections } = await serviceClient
    .from('collection_sections')
    .select('id, heading, body, display_order')
    .eq('collection_id', id)
    .order('display_order', { ascending: true })

  return (
    <div className="max-w-[800px] space-y-8">
      <PageHeader
        title="Edit Collection"
        sub={collection.title}
        back={{ href: '/admin/collections', label: 'Collections' }}
      />

      {/* Collection details */}
      <div className={`${PANEL} p-6`}>
        <h2 className={`${DETAIL_TITLE} mb-4`}>Details</h2>
        <CollectionAdminForm
          action={updateCollectionAction}
          defaultValues={collection}
          redirectOnSuccess="/admin/collections"
        />
      </div>

      {/* Listings in collection — with editorial blurbs */}
      <div className={`${PANEL} p-6 space-y-5`}>
        <div>
          <h2 className={DETAIL_TITLE}>Businesses</h2>
          <p className={`mt-0.5 ${KIT_HINT}`}>
            {listings.length} {listings.length === 1 ? 'business' : 'businesses'} · add a blurb to
            give each its editorial context
          </p>
        </div>

        {listings.length > 0 && (
          <div className="space-y-4">
            {listings.map((listing) => (
              <div
                key={listing.itemId}
                className={`border p-4 ${KIT_INNER}`}
              >
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="min-w-0">
                    <h3 className="font-subhead font-semibold text-brand-black tracking-normal truncate text-base whitespace-normal">
                      {listing.name}
                    </h3>
                    {listing.tagline && (
                      <p
                        className={`truncate mt-0.5 whitespace-normal ${KIT_HINT}`}
                      >
                        {listing.tagline}
                      </p>
                    )}
                  </div>
                  <form action={formAction(removeCollectionItemAction)}>
                    <input type="hidden" name="item_id" value={listing.itemId} />
                    <button
                      type="submit"
                      aria-label={`Remove ${listing.name} from collection`}
                      className="flex items-center justify-center transition-colors size-11 rounded-full text-charcoal hover:bg-[#F4F4F7] hover:text-ink"
                    >
                      <X className="size-4" aria-hidden="true" />
                    </button>
                  </form>
                </div>

                <form
                  action={formAction(updateCollectionItemAction)}
                  className="space-y-4"
                >
                  <input type="hidden" name="item_id" value={listing.itemId} />
                  <div className="flex flex-wrap gap-4">
                    <div className={`${KIT_SLOT} flex-1 basis-[220px]`}>
                      <FieldLabel htmlFor={`pill-${listing.itemId}`} optional>
                        Pill
                      </FieldLabel>
                      <p
                        id={`pill-${listing.itemId}-hint`}
                        className="mb-1.5 font-body text-sm text-charcoal block"
                      >
                        Example: Editor&rsquo;s Pick
                      </p>
                      <input
                        id={`pill-${listing.itemId}`}
                        aria-describedby={`pill-${listing.itemId}-hint`}
                        name="headline"
                        aria-label={`Pill for ${listing.name}`}
                        type="text"
                        maxLength={40}
                        defaultValue={listing.headline ?? ''}
                        placeholder="Pill (optional), e.g. Editor's pick"
                        className={`${inputCls} w-full max-w-none`}
                      />
                    </div>
                    <div className={`${KIT_SLOT} self-end`}>
                      <FieldLabel htmlFor={`order-${listing.itemId}`}>Order</FieldLabel>
                      <input
                        id={`order-${listing.itemId}`}
                        name="display_order"
                        type="number"
                        defaultValue={listing.display_order}
                        aria-label={`Order of ${listing.name}`}
                        className={`${inputCls} w-24 shrink-0`}
                      />
                    </div>
                  </div>
                  <div className="min-w-0">
                    <FieldLabel htmlFor={`blurb-${listing.itemId}`} optional>
                      Blurb
                    </FieldLabel>
                    <textarea
                      id={`blurb-${listing.itemId}`}
                      name="blurb"
                      aria-label={`Blurb for ${listing.name}`}
                      rows={2}
                      defaultValue={listing.blurb ?? ''}
                      placeholder="Why this business is in the collection…"
                      className={textareaCls}
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className={`font-subhead transition-colors ${KIT_SECONDARY}`}
                    >
                      Save Blurb
                      <span className="sr-only inline"> for {listing.name}</span>
                    </button>
                  </div>
                </form>
              </div>
            ))}
          </div>
        )}

        {/* Add listing by ID */}
        <h3 className="font-subhead text-base font-semibold text-ink block">
          Add a Business
        </h3>
        <form
          action={formAction(addCollectionItemAction)}
          className="flex !mt-3 flex-wrap items-end gap-3 pt-0"
        >
          <input type="hidden" name="collection_id" value={id} />
          <div className={`${KIT_SLOT} flex-1 basis-[240px]`}>
            <FieldLabel htmlFor="listing_id">Listing ID</FieldLabel>
            <p
              id="listing_id-hint"
              className="mb-1.5 font-body text-sm text-charcoal block"
            >
              Copy the ID from the business&rsquo;s page under Entities.
            </p>
            <input
              id="listing_id"
              aria-describedby="listing_id-hint"
              name="listing_id"
              aria-label="Listing ID"
              type="text"
              placeholder="Listing UUID"
              required
              className={`flex-1 h-9 border font-body focus:outline-none focus:ring-2 focus:ring-amber-gold/60 w-full ${KIT_FIELD} ${KIT_NO_EXAMPLE}`}
            />
          </div>
          <button
            type="submit"
            className={`font-subhead transition-colors shrink-0 ${KIT_SECONDARY}`}
          >
            Add Business
          </button>
        </form>
      </div>

      {/* Editorial sections */}
      <div className={`${PANEL} p-6 space-y-5`}>
        <div>
          <h2 className={DETAIL_TITLE}>Editorial Sections</h2>
          <p className={`mt-0.5 ${KIT_HINT}`}>
              Shown below the business list, such as &ldquo;How We Chose These&rdquo;.
          </p>
        </div>

        {(sections ?? []).length > 0 && (
          <div className="space-y-4">
            {(sections ?? []).map((section) => (
              <div
                key={section.id}
                className={`border p-4 ${KIT_INNER}`}
              >
                <form
                  action={formAction(updateCollectionSectionAction)}
                  className="space-y-4"
                >
                  <input type="hidden" name="section_id" value={section.id} />
                  <div className="flex flex-wrap gap-4">
                    <div className={`${KIT_SLOT} flex-1 basis-[220px]`}>
                      <FieldLabel htmlFor={`heading-${section.id}`}>Heading</FieldLabel>
                      <input
                        id={`heading-${section.id}`}
                        name="heading"
                        aria-label={`Heading of ${section.heading}`}
                        type="text"
                        required
                        defaultValue={section.heading}
                        placeholder="Section heading"
                        className={`${inputCls} w-full flex-1 min-w-0`}
                      />
                    </div>
                    <div className={KIT_SLOT}>
                      <FieldLabel htmlFor={`order-${section.id}`}>Order</FieldLabel>
                      <input
                        id={`order-${section.id}`}
                        name="display_order"
                        type="number"
                        defaultValue={section.display_order}
                        aria-label={`Order of ${section.heading}`}
                        className={`${inputCls} w-24 shrink-0`}
                      />
                    </div>
                  </div>
                  <div className="min-w-0">
                    <FieldLabel htmlFor={`body-${section.id}`} optional>
                      Text
                    </FieldLabel>
                    <p
                      id={`body-${section.id}-hint`}
                      className="mb-1.5 font-body text-sm text-charcoal block"
                    >
                      Use ## for headings and &gt; for quotes.
                    </p>
                    <textarea
                      id={`body-${section.id}`}
                      aria-describedby={`body-${section.id}-hint`}
                      name="body"
                      aria-label={`Text for ${section.heading}`}
                      rows={4}
                      defaultValue={section.body ?? ''}
                      placeholder="Section text. Use ## for headings, > for quotes…"
                      className={textareaCls}
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="submit"
                      className={`font-subhead transition-colors ${KIT_SECONDARY}`}
                    >
                      Save Section
                      <span className="sr-only inline">, {section.heading}</span>
                    </button>
                  </div>
                </form>
                <form
                  action={formAction(removeCollectionSectionAction)}
                  className="flex justify-end mt-2"
                >
                  <input type="hidden" name="section_id" value={section.id} />
                  <button
                    type="submit"
                    className={`font-subhead hover:no-underline ${KIT_DANGER}`}
                  >
                    Remove Section
                    <span className="sr-only inline">, {section.heading}</span>
                  </button>
                </form>
              </div>
            ))}
          </div>
        )}

        {/* Add section */}
        <form
          action={formAction(addCollectionSectionAction)}
          className="pt-2 border-t space-y-4 border-[#E7E6EB]"
        >
          <input type="hidden" name="collection_id" value={id} />
          <h3 className="font-subhead font-semibold text-brand-black tracking-normal pt-2 text-base">
            Add a Section
          </h3>
          <div className="min-w-0">
            <FieldLabel htmlFor="new-heading">Heading</FieldLabel>
            <input
              id="new-heading"
              name="heading"
              aria-label="Heading of the New Section"
              type="text"
              required
              placeholder="Section heading"
              className={`${inputCls} w-full`}
            />
          </div>
          <div className="min-w-0">
            <FieldLabel htmlFor="new-body" optional>
              Text
            </FieldLabel>
            <textarea
              id="new-body"
              name="body"
              aria-label="Text of the New Section"
              rows={3}
              placeholder="Section text…"
              className={textareaCls}
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className={`font-subhead transition-colors ${KIT_SECONDARY}`}
            >
              Add Section
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
