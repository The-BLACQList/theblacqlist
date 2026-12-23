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
import { KIT_FIELD, KIT_LABEL, KIT_SECONDARY } from '@/components/admin/refresh/buttons'
import {
  FormHint,
  KIT_HINT,
  KIT_INNER,
  KIT_NO_EXAMPLE,
  OptionalMark,
} from '@/components/admin/refresh/form'

export const metadata: Metadata = { title: 'Edit Guide' }

interface Props {
  params: Promise<{ id: string }>
}

const inputCls = `w-full h-11 border font-body focus:outline-none focus:ring-2 focus:ring-amber-gold/60 ${KIT_FIELD} ${KIT_NO_EXAMPLE}`
const textareaCls = `w-full border font-body focus:outline-none focus:ring-2 focus:ring-amber-gold/60 resize-y ${KIT_FIELD} ${KIT_NO_EXAMPLE}`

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
          <p className={`mt-0.5 ${KIT_HINT}`}>
            {sectionList.length} {sectionList.length === 1 ? 'section' : 'sections'}
          </p>
        </div>

        {sectionList.length > 0 && (
          <div className="space-y-3">
            {sectionList.map((section, i) => (
              <div key={section.id} className={`border p-4 ${KIT_INNER}`}>
                <div className="flex items-center justify-between mb-2">
                  <span className={`font-semibold ${KIT_HINT}`}>Section {i + 1}</span>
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
                      className="flex items-center justify-center transition-colors size-11 rounded-full text-charcoal hover:bg-[#F4F4F7] hover:text-ink"
                    >
                      <Trash2 className="size-5" aria-hidden="true" />
                    </button>
                  </form>
                </div>
                <h3 className="font-subhead font-semibold text-brand-black tracking-normal text-base">
                  {section.heading}
                </h3>
                {section.body && (
                  <p className={`mt-1 line-clamp-2 leading-relaxed ${KIT_HINT}`}>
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
          className="pt-2 border-t space-y-4 border-[#E7E6EB]"
        >
          <h3 className="font-subhead font-semibold text-brand-black tracking-normal pt-1 text-base">
            Add a Section
          </h3>
          <input type="hidden" name="guide_id" value={id} />
          <input type="hidden" name="display_order" value={nextOrder} />
          <div className="space-y-1">
            <label htmlFor="heading" className={`block font-subhead ${KIT_LABEL}`}>
              Heading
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
            <label htmlFor="body" className={`block font-subhead ${KIT_LABEL}`}>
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
            <button type="submit" className={`font-subhead transition-colors ${KIT_SECONDARY}`}>
              Add Section
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
