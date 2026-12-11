import type { Metadata } from 'next'

import { requireAdmin } from '@/lib/admin/guard'
import { BrandForm, EMPTY_BRAND } from '@/components/admin/directory/BrandForm'

import { BackLink } from '../_back'

export const metadata: Metadata = { title: 'Add Brand' }

export default async function NewBrandPage() {
  await requireAdmin()
  return (
    <div className="max-w-[640px] space-y-6">
      <div>
        <BackLink href="/admin/marketplace/directory" label="Brand Directory" />
        <h1 className="font-headline text-2xl text-brand-black">Add Brand</h1>
      </div>
      <div className="rounded-xl border border-charcoal/10 bg-white p-6">
        <BrandForm initial={EMPTY_BRAND} />
      </div>
    </div>
  )
}
