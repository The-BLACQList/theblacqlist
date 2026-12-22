import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { MK_CARD } from '@/components/admin/marketplace/look'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { requireAdmin } from '@/lib/admin/guard'
import { createServiceClient } from '@/lib/supabase/server'
import {
  DirectoryProductForm,
  EMPTY_DIRECTORY_PRODUCT,
} from '@/components/admin/directory/DirectoryProductForm'

export const metadata: Metadata = { title: 'Add Product' }

export default async function NewDirectoryProductPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  await requireAdmin()
  const { id } = await params
  const { data: brand } = await createServiceClient()
    .from('directory_brands')
    .select('id, name')
    .eq('id', id)
    .maybeSingle()
  if (!brand) notFound()

  return (
    <div className="max-w-[640px] space-y-6">
      <PageHeader
        title="Add Product"
        back={{ href: `/admin/marketplace/directory/${brand.id}`, label: brand.name }}
        plain={{ back: 'arrow' }}
      />
      <div
        className={`rounded-xl border border-charcoal/10 bg-white p-6 look-new:max-md:p-5 ${MK_CARD}`}
      >
        <DirectoryProductForm brandId={brand.id} initial={EMPTY_DIRECTORY_PRODUCT} />
      </div>
    </div>
  )
}
