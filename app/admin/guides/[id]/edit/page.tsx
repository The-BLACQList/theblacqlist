import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Trash2 } from 'lucide-react'

import { requireAdmin } from '@/lib/admin/guard'
import { createServiceClient } from '@/lib/supabase/server'
import {
  updateGuideAction,
  createGuideSectionAction,
  deleteGuideSectionAction,
} from '@/lib/actions/editorial/guides'
import { GuideAdminForm } from '@/components/editorial/AdminEditorialForm'
import { DETAIL_TITLE, PANEL } from '@/components/admin/adminClasses'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { NEW_FIELD, NEW_LABEL, NEW_SECONDARY } from '@/components/admin/refresh/buttons'
import {
  FormHint,
  NEW_HINT,
  NEW_INNER,
  NEW_NO_EXAMPLE,
  OptionalMark,
  RequiredStar,
  Words,
} from '@/components/admin/refresh/form'

export const metadata: Metadata = { title: 'Edit Guide' }

interface Props {
  params: Promise<{ id: string }>
}

const inputCls = `w-full h-11 px-3 rounded-lg border border-charcoal/20 bg-white font-body text-sm text-brand-black placeholder:text-charcoal-faint focus:outline-none focus:ring-2 focus:ring-amber-gold/60 ${NEW_FIELD} ${NEW_NO_EXAMPLE}`
const textareaCls = `w-full px-3 py-2.5 rounded-lg border border-charcoal/20 bg-white font-body text-sm text-brand-black placeholder:text-charcoal-faint focus:outline-none focus:ring-2 focus:ring-amber-gold/60 resize-y ${NEW_FIELD} ${NEW_NO_EXAMPLE}`

export default async function EditGuidePage({ params }: Props) {
  await requireAdmin()
  const { id } = await params
  const serviceClient = createServiceClient()

  const { data: guide } = await serviceClient
    .from('guides')
    .select('id, title, slug, subtitle, description, city, meta_description, status')
    .eq('id', id)
    .single()

  if (!guide) notFound()

  const { data: sections } = await serviceClient
    .from('guide_sections')
    .select('id, heading, body, display_order')
    .eq('guide_id', id)
    .order('display_order', { ascending: true })

  const sectionList = sections ?? []
  const nextOrder =
    sectionList.length > 0 ? Math.max(...sectionList.map((s) => s.display_order)) + 1 : 0

  return (
    <div className="max-w-[800px] space-y-8">
      <PageHeader
        title="Edit Guide"
        sub={guide.title}
        back={{ href: '/admin/guides', label: 'Guides' }}
        plain={{ back: 'arrow' }}
      />

      {/* Guide details */}
      <div className={`${PANEL} p-6`}>
        <h2 className={`${DETAIL_TITLE} mb-4`}>Details</h2>
        <GuideAdminForm
          action={updateGuideAction}
          defaultValues={guide}
          redirectOnSuccess="/admin/guides"
        />
      </div>

      {/* Sections */}
      <div className={`${PANEL} p-6 space-y-5`}>
        <div>
          <h2 className={DETAIL_TITLE}>Sections</h2>
          <p className={`font-subhead text-xs text-charcoal-soft mt-0.5 ${NEW_HINT}`}>
            {sectionList.length} {sectionList.length === 1 ? 'section' : 'sections'}
          </p>
        </div>

        {sectionList.length > 0 && (
          <div className="space-y-3">
            {sectionList.map((section, i) => (
              <div
                key={section.id}
                className={`rounded-lg border border-charcoal/10 bg-[#f9f9fb] p-4 ${NEW_INNER}`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span
                    className={`font-subhead text-xs text-charcoal-faint font-semibold ${NEW_HINT}`}
                  >
                    Section {i + 1}
                  </span>
                  <form
                    action={
                      deleteGuideSectionAction.bind(null, null) as unknown as (
                        formData: FormData
                      ) => Promise<void>
                    }
                  >
                    <input type="hidden" name="id" value={section.id} />
                    <button
                      type="submit"
                      aria-label={`Delete Section ${i + 1}, ${section.heading}`}
                      className="flex items-center justify-center size-7 rounded text-charcoal-faint hover:text-red-500 hover:bg-red-50 transition-colors look-new:size-11 look-new:rounded-full look-new:text-charcoal look-new:hover:bg-[#F4F4F7] look-new:hover:text-ink"
                    >
                      <Trash2 className="size-3.5 look-new:size-5" aria-hidden="true" />
                    </button>
                  </form>
                </div>
                <h3 className="font-subhead text-sm font-semibold text-brand-black tracking-normal look-new:text-base">
                  {section.heading}
                </h3>
                {section.body && (
                  <p
                    className={`font-body text-xs text-charcoal-soft mt-1 line-clamp-2 leading-relaxed ${NEW_HINT}`}
                  >
                    {section.body.substring(0, 120)}…
                  </p>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Add section */}
        <form
          action={
            createGuideSectionAction.bind(null, null) as unknown as (
              formData: FormData
            ) => Promise<void>
          }
          className="space-y-3 pt-2 border-t border-charcoal/10 look-new:space-y-4 look-new:border-[#E7E6EB]"
        >
          <h3 className="font-subhead text-xs font-semibold text-brand-black tracking-normal pt-1 look-new:text-base">
            <Words today="Add section">Add a Section</Words>
          </h3>
          <input type="hidden" name="guide_id" value={id} />
          <input type="hidden" name="display_order" value={nextOrder} />
          <div className="space-y-1">
            <label
              htmlFor="heading"
              className={`block font-subhead text-sm font-semibold text-brand-black ${NEW_LABEL}`}
            >
              Heading
              <RequiredStar />
            </label>
            <FormHint id="heading-hint" example="Best Brunch Spots" />
            <input
              id="heading"
              aria-describedby="heading-hint"
              name="heading"
              type="text"
              required
              maxLength={200}
              placeholder="e.g. Best Brunch Spots"
              className={inputCls}
            />
          </div>
          <div className="space-y-1">
            <label
              htmlFor="body"
              className={`block font-subhead text-sm font-semibold text-brand-black ${NEW_LABEL}`}
            >
              Body
              <OptionalMark />
            </label>
            <textarea
              id="body"
              name="body"
              rows={5}
              placeholder="Section content…"
              className={textareaCls}
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className={`h-9 px-5 rounded-full bg-amber-gold hover:bg-light-gold text-brand-black font-subhead font-bold text-sm transition-colors ${NEW_SECONDARY}`}
            >
              Add Section
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
