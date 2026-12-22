import type { Metadata } from 'next'
import { requireAdmin } from '@/lib/admin/guard'
import { createClient } from '@/lib/supabase/server'
import { SponsoredPlacementForm } from './SponsoredPlacementForm'
import { PANEL } from '@/components/admin/adminClasses'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'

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

      <div className="rounded-xl border border-amber-gold/20 bg-amber-gold/5 px-5 py-4">
        <p className="font-subhead text-xs font-semibold text-charcoal-soft mb-1">
          How placements work
        </p>
        <ul className="font-body text-xs text-charcoal-soft space-y-1 list-disc list-inside">
          <li>
            Positions 1–3 reserve the first, second, and third card slots in discover results.
          </li>
          <li>
            If city and category are both set, the placement only shows when both filters match.
          </li>
          <li>If left blank, the placement shows across all cities/categories respectively.</li>
          <li>The &ldquo;Sponsored&rdquo; badge is always visible — it cannot be hidden.</li>
        </ul>
      </div>
    </div>
  )
}
