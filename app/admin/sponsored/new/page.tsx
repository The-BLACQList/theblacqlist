import type { Metadata } from 'next'
import { requireAdmin } from '@/lib/admin/guard'
import { createClient } from '@/lib/supabase/server'
import { SponsoredPlacementForm } from './SponsoredPlacementForm'
import { PANEL } from '@/components/admin/adminClasses'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { KIT_BOX } from '@/components/admin/refresh/buttons'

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
      />

      <div className={`${PANEL} p-6`}>
        <SponsoredPlacementForm
          cities={(cities ?? []) as { id: string; name: string }[]}
          categories={(categories ?? []) as { id: string; name: string }[]}
        />
      </div>

      <div className={`${KIT_BOX} px-6 py-5`}>
        <h2 className="mb-2 font-headline text-[20px] font-medium leading-[1.25] text-ink">
          How Placements Work
        </h2>
        <ul className="font-body list-disc list-outside space-y-2 pl-5 text-base text-charcoal">
          <li>
            Positions 1–3 reserve the first, second, and third card slots in discover results.
          </li>
          <li>
            If city and category are both set, the placement only shows when both filters match.
          </li>
          <li>With no city or category set, the placement shows for all of them.</li>
          <li>The &ldquo;Sponsored&rdquo; badge always shows. It cannot be hidden.</li>
        </ul>
      </div>
    </div>
  )
}
