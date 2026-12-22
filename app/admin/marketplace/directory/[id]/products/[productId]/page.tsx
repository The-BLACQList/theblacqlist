import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { MK_CARD } from '@/components/admin/marketplace/look'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { requireAdmin } from '@/lib/admin/guard'
import { createServiceClient } from '@/lib/supabase/server'
import { DirectoryProductForm } from '@/components/admin/directory/DirectoryProductForm'

export const metadata: Metadata = { title: 'Edit Product' }

const dollars = (cents: number) => (cents / 100).toFixed(2)

export default async function EditDirectoryProductPage({
  params,
}: {
  params: Promise<{ id: string; productId: string }>
}) {
  await requireAdmin()
  const { id, productId } = await params
  const db = createServiceClient()
  const [{ data: brand }, { data: p }] = await Promise.all([
    db.from('directory_brands').select('id, name').eq('id', id).maybeSingle(),
    db.from('directory_products').select('*').eq('id', productId).eq('brand_id', id).maybeSingle(),
  ])
  if (!brand || !p) notFound()

  return (
    <div className="max-w-[640px] space-y-6">
      <PageHeader
        title={p.name}
        back={{ href: `/admin/marketplace/directory/${brand.id}`, label: brand.name }}
        plain={{ back: 'arrow' }}
      />
      <div
        className={`rounded-xl border border-charcoal/10 bg-white p-6 look-new:max-md:p-5 ${MK_CARD}`}
      >
        <DirectoryProductForm
          brandId={brand.id}
          productId={p.id}
          initial={{
            name: p.name,
            description: p.description ?? '',
            image_path: p.image_path,
            department: p.department,
            product_type: p.product_type ?? '',
            price_low: dollars(p.price_low_cents),
            price_high: p.price_high_cents === p.price_low_cents ? '' : dollars(p.price_high_cents),
            size_text: p.size_text ?? '',
            status: p.status as 'draft' | 'listed' | 'hidden',
          }}
        />
      </div>
    </div>
  )
}
