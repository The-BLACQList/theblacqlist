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
  NEW_DANGER,
  NEW_FIELD,
  NEW_SECONDARY,
} from '@/components/admin/refresh/buttons'
import {
  NewLabel,
  NEW_HINT,
  NEW_INNER,
  NEW_NO_EXAMPLE,
  NEW_SLOT,
  Words,
} from '@/components/admin/refresh/form'

export const metadata: Metadata = { title: 'Edit Collection' }

interface Props {
  params: Promise<{ id: string }>
}

// Server actions used directly in <form action> need the (formData) => Promise<void> shape.
function formAction<S>(action: (prev: S, fd: FormData) => Promise<S>) {
  return action.bind(null, null as S) as unknown as (formData: FormData) => Promise<void>
}

const inputCls = `w-full h-9 px-3 rounded-lg border border-charcoal/20 bg-white font-body text-sm text-brand-black placeholder:text-charcoal-faint focus:outline-none focus:ring-2 focus:ring-amber-gold/60 ${NEW_FIELD} ${NEW_NO_EXAMPLE}`
const textareaCls = `w-full px-3 py-2 rounded-lg border border-charcoal/20 bg-white font-body text-sm text-brand-black placeholder:text-charcoal-faint focus:outline-none focus:ring-2 focus:ring-amber-gold/60 resize-y ${NEW_FIELD} ${NEW_NO_EXAMPLE}`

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
        plain={{ back: 'arrow' }}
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
          <p className={`font-subhead text-xs text-charcoal-soft mt-0.5 ${NEW_HINT}`}>
            {listings.length} {listings.length === 1 ? 'business' : 'businesses'} · add a blurb to
            give each its editorial context
          </p>
        </div>

        {listings.length > 0 && (
          <div className="space-y-4">
            {listings.map((listing) => (
              <div
                key={listing.itemId}
                className={`rounded-lg border border-charcoal/10 p-4 ${NEW_INNER}`}
              >
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="min-w-0">
                    <h3 className="font-subhead text-sm font-semibold text-brand-black tracking-normal truncate look-new:text-base look-new:whitespace-normal">
                      {listing.name}
                    </h3>
                    {listing.tagline && (
                      <p
                        className={`font-body text-xs text-charcoal-soft truncate mt-0.5 look-new:whitespace-normal ${NEW_HINT}`}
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
                      className="flex items-center justify-center size-8 rounded-lg text-charcoal-faint hover:text-red-500 hover:bg-red-50 transition-colors look-new:size-11 look-new:rounded-full look-new:text-charcoal look-new:hover:bg-[#F4F4F7] look-new:hover:text-ink"
                    >
                      <X className="size-4" aria-hidden="true" />
                    </button>
                  </form>
                </div>

                <form
                  action={formAction(updateCollectionItemAction)}
                  className="space-y-2 look-new:space-y-4"
                >
                  <input type="hidden" name="item_id" value={listing.itemId} />
                  <div className="flex gap-2 look-new:flex-wrap look-new:gap-4">
                    <div className={`${NEW_SLOT} look-new:flex-1 look-new:basis-[220px]`}>
                      <NewLabel htmlFor={`pill-${listing.itemId}`} optional>
                        Pill
                      </NewLabel>
                      <p
                        id={`pill-${listing.itemId}-hint`}
                        className="mb-1.5 hidden font-body text-sm text-charcoal look-new:block"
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
                        className={`${inputCls} max-w-[220px] look-new:max-w-none`}
                      />
                    </div>
                    <div className={`${NEW_SLOT} look-new:self-end`}>
                      <NewLabel htmlFor={`order-${listing.itemId}`}>Order</NewLabel>
                      <input
                        id={`order-${listing.itemId}`}
                        name="display_order"
                        type="number"
                        defaultValue={listing.display_order}
                        aria-label={`Order of ${listing.name}`}
                        className={`${inputCls} w-20 look-new:w-24 look-new:shrink-0`}
                      />
                    </div>
                  </div>
                  <div className="look-new:min-w-0">
                    <NewLabel htmlFor={`blurb-${listing.itemId}`} optional>
                      Blurb
                    </NewLabel>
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
                      className={`h-8 px-4 rounded-lg bg-charcoal/10 hover:bg-charcoal/20 text-brand-black font-subhead font-bold text-xs transition-colors ${NEW_SECONDARY}`}
                    >
                      Save Blurb
                      <span className="sr-only hidden look-new:inline"> for {listing.name}</span>
                    </button>
                  </div>
                </form>
              </div>
            ))}
          </div>
        )}

        {/* Add listing by ID */}
        <h3 className="hidden font-subhead text-base font-semibold text-ink look-new:block">
          Add a Business
        </h3>
        <form
          action={formAction(addCollectionItemAction)}
          className="flex gap-2 pt-2 look-new:!mt-3 look-new:flex-wrap look-new:items-end look-new:gap-3 look-new:pt-0"
        >
          <input type="hidden" name="collection_id" value={id} />
          <div className={`${NEW_SLOT} look-new:flex-1 look-new:basis-[240px]`}>
            <NewLabel htmlFor="listing_id">Listing ID</NewLabel>
            <p
              id="listing_id-hint"
              className="mb-1.5 hidden font-body text-sm text-charcoal look-new:block"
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
              className={`flex-1 h-9 px-3 rounded-lg border border-charcoal/20 bg-white font-body text-sm text-brand-black placeholder:text-charcoal-faint focus:outline-none focus:ring-2 focus:ring-amber-gold/60 look-new:w-full ${NEW_FIELD} ${NEW_NO_EXAMPLE}`}
            />
          </div>
          <button
            type="submit"
            className={`h-9 px-4 rounded-lg bg-amber-gold hover:bg-light-gold text-brand-black font-subhead font-bold text-xs transition-colors shrink-0 ${NEW_SECONDARY}`}
          >
            <Words today="Add">Add Business</Words>
          </button>
        </form>
        <p className="font-body text-xs text-charcoal-faint look-new:hidden">
          Paste a listing UUID from the Entities admin to add it to this collection.
        </p>
      </div>

      {/* Editorial sections */}
      <div className={`${PANEL} p-6 space-y-5`}>
        <div>
          <h2 className={DETAIL_TITLE}>Editorial Sections</h2>
          <p className={`font-subhead text-xs text-charcoal-soft mt-0.5 ${NEW_HINT}`}>
            <Words
              today={
                <>
                  Narrative blocks shown below the business list (e.g. &ldquo;How we chose
                  these&rdquo;).
                </>
              }
            >
              Shown below the business list, such as &ldquo;How We Chose These&rdquo;.
            </Words>
          </p>
        </div>

        {(sections ?? []).length > 0 && (
          <div className="space-y-4">
            {(sections ?? []).map((section) => (
              <div
                key={section.id}
                className={`rounded-lg border border-charcoal/10 p-4 ${NEW_INNER}`}
              >
                <form
                  action={formAction(updateCollectionSectionAction)}
                  className="space-y-2 look-new:space-y-4"
                >
                  <input type="hidden" name="section_id" value={section.id} />
                  <div className="flex gap-2 look-new:flex-wrap look-new:gap-4">
                    <div className={`${NEW_SLOT} look-new:flex-1 look-new:basis-[220px]`}>
                      <NewLabel htmlFor={`heading-${section.id}`}>Heading</NewLabel>
                      <input
                        id={`heading-${section.id}`}
                        name="heading"
                        aria-label={`Heading of ${section.heading}`}
                        type="text"
                        required
                        defaultValue={section.heading}
                        placeholder="Section heading"
                        className={`${inputCls} flex-1 look-new:min-w-0`}
                      />
                    </div>
                    <div className={NEW_SLOT}>
                      <NewLabel htmlFor={`order-${section.id}`}>Order</NewLabel>
                      <input
                        id={`order-${section.id}`}
                        name="display_order"
                        type="number"
                        defaultValue={section.display_order}
                        aria-label={`Order of ${section.heading}`}
                        className={`${inputCls} w-20 look-new:w-24 look-new:shrink-0`}
                      />
                    </div>
                  </div>
                  <div className="look-new:min-w-0">
                    <NewLabel htmlFor={`body-${section.id}`} optional>
                      Text
                    </NewLabel>
                    <p
                      id={`body-${section.id}-hint`}
                      className="mb-1.5 hidden font-body text-sm text-charcoal look-new:block"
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
                      className={`h-8 px-4 rounded-lg bg-charcoal/10 hover:bg-charcoal/20 text-brand-black font-subhead font-bold text-xs transition-colors ${NEW_SECONDARY}`}
                    >
                      Save Section
                      <span className="sr-only hidden look-new:inline">, {section.heading}</span>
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
                    className={`font-subhead text-xs font-semibold text-red-500 hover:underline look-new:hover:no-underline ${NEW_DANGER}`}
                  >
                    Remove Section
                    <span className="sr-only hidden look-new:inline">, {section.heading}</span>
                  </button>
                </form>
              </div>
            ))}
          </div>
        )}

        {/* Add section */}
        <form
          action={formAction(addCollectionSectionAction)}
          className="space-y-2 pt-2 border-t border-charcoal/10 look-new:space-y-4 look-new:border-[#E7E6EB]"
        >
          <input type="hidden" name="collection_id" value={id} />
          <h3 className="font-subhead text-xs font-semibold text-brand-black tracking-normal pt-2 look-new:text-base">
            <Words today="Add a section">Add a Section</Words>
          </h3>
          <div className="look-new:min-w-0">
            <NewLabel htmlFor="new-heading">Heading</NewLabel>
            <input
              id="new-heading"
              name="heading"
              aria-label="Heading of the New Section"
              type="text"
              required
              placeholder="Section heading"
              className={inputCls}
            />
          </div>
          <div className="look-new:min-w-0">
            <NewLabel htmlFor="new-body" optional>
              Text
            </NewLabel>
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
              className={`h-9 px-4 rounded-lg bg-amber-gold hover:bg-light-gold text-brand-black font-subhead font-bold text-xs transition-colors ${NEW_SECONDARY}`}
            >
              Add Section
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
