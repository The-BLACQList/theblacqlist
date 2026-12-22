import type { Metadata } from 'next'
import { requireAdmin } from '@/lib/admin/guard'
import { createClient } from '@/lib/supabase/server'
import { SponsoredPlacementForm } from './SponsoredPlacementForm'
import { PANEL } from '@/components/admin/adminClasses'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { NEW_BOX } from '@/components/admin/refresh/buttons'
import { Words } from '@/components/admin/refresh/form'

export const metadata: Metadata = { title: 'New Sponsored Placement | Admin' }

export default async function NewSponsoredPlacementPage() {
  await requireAdmin()
  const supabase = await createClient()

  const [{ data: cities }, { data: categories }] = await Promise.all([
    supabase.from('cities').select('id, name').order('name'),
    supabase.from('categories').select('id, name').eq('is_active', true).order('name'),
  ])

  return (
    <div className="max-w-[640px] space-y-6">
      <PageHeader
        title="New Sponsored Placement"
        sub="Configure a listing to appear at a fixed position in discover results."
        back={{ href: '/admin/sponsored', label: 'Sponsored Placements' }}
        plain={{ back: 'arrow' }}
      />

      <div className={`${PANEL} p-6`}>
        <SponsoredPlacementForm
          cities={(cities ?? []) as { id: string; name: string }[]}
          categories={(categories ?? []) as { id: string; name: string }[]}
        />
      </div>

      <div
        className={`rounded-xl border border-amber-gold/20 bg-amber-gold/5 px-5 py-4 ${NEW_BOX} look-new:px-6 look-new:py-5`}
      >
        <h2 className="font-subhead text-xs font-semibold text-charcoal-soft mb-1 look-new:mb-2 look-new:font-headline look-new:text-[20px] look-new:font-medium look-new:leading-[1.25] look-new:text-ink">
          <Words today="How placements work">How Placements Work</Words>
        </h2>
        <ul
          className={`font-body text-xs text-charcoal-soft space-y-1 list-disc list-inside look-new:list-outside look-new:space-y-2 look-new:pl-5 look-new:text-base look-new:text-charcoal`}
        >
          <li>
            Positions 1–3 reserve the first, second, and third card slots in discover results.
          </li>
          <li>
            If city and category are both set, the placement only shows when both filters match.
          </li>
          <li>
            <Words today="If left blank, the placement shows across all cities/categories respectively.">
              With no city or category set, the placement shows for all of them.
            </Words>
          </li>
          <li>
            <Words
              today={
                <>The &ldquo;Sponsored&rdquo; badge is always visible — it cannot be hidden.</>
              }
            >
              The &ldquo;Sponsored&rdquo; badge always shows. It cannot be hidden.
            </Words>
          </li>
        </ul>
      </div>
    </div>
  )
}
