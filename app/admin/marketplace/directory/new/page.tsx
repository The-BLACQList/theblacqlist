import type { Metadata } from 'next'

import { MK_CARD } from '@/components/admin/marketplace/look'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { requireAdmin } from '@/lib/admin/guard'
import { BrandForm, EMPTY_BRAND } from '@/components/admin/directory/BrandForm'

export const metadata: Metadata = { title: 'Add Brand' }

export default async function NewBrandPage() {
  await requireAdmin()
  return (
    <div className="max-w-[640px] space-y-6">
      <PageHeader
        title="Add Brand"
        back={{ href: '/admin/marketplace/directory', label: 'Brand Directory' }}
        plain={{ back: 'arrow' }}
      />
      <div
        className={`rounded-xl border border-charcoal/10 bg-white p-6 look-new:max-md:p-5 ${MK_CARD}`}
      >
        <BrandForm initial={EMPTY_BRAND} />
      </div>
    </div>
  )
}
