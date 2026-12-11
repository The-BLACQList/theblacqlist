import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { requireAdmin } from '@/lib/admin/guard'
import { createServiceClient } from '@/lib/supabase/server'
import {
  DirectoryProductForm,
  EMPTY_DIRECTORY_PRODUCT,
} from '@/components/admin/directory/DirectoryProductForm'

import { BackLink } from '../../../_back'

export const metadata: Metadata = { title: 'Add Product' }

export default async function NewDirectoryProductPage({ params }: { params: Promise<{ id: string }> }) {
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
      <div>
        <BackLink href={`/admin/marketplace/directory/${brand.id}`} label={brand.name} />
        <h1 className="font-headline text-2xl text-brand-black">Add Product</h1>
      </div>
      <div className="rounded-xl border border-charcoal/10 bg-white p-6">
        <DirectoryProductForm brandId={brand.id} initial={EMPTY_DIRECTORY_PRODUCT} />
      </div>
    </div>
  )
}
