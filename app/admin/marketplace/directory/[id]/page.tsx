import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { requireAdmin } from '@/lib/admin/guard'
import { DEPARTMENT_LABELS, isProductDepartment } from '@/lib/marketplace/departments'
import { createServiceClient } from '@/lib/supabase/server'
import { BrandForm } from '@/components/admin/directory/BrandForm'

import { BackLink, STATUS_LABEL, formatRange } from '../_back'

export const metadata: Metadata = { title: 'Edit Brand' }

export default async function EditBrandPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin()
  const { id } = await params
  const db = createServiceClient()
  const [{ data: brand }, { data: products }] = await Promise.all([
    db.from('directory_brands').select('*').eq('id', id).maybeSingle(),
    db
      .from('directory_products')
      .select('id, name, department, product_type, price_low_cents, price_high_cents, size_text, status')
      .eq('brand_id', id)
      .order('name'),
  ])
  if (!brand) notFound()

  return (
    <div className="max-w-3xl space-y-8">
      <div>
        <BackLink href="/admin/marketplace/directory" label="Brand Directory" />
        <h1 className="font-headline text-2xl text-brand-black">{brand.name}</h1>
      </div>

      <div className="rounded-xl border border-charcoal/10 bg-white p-6">
        <BrandForm
          brandId={brand.id}
          initial={{
            name: brand.name,
            website_url: brand.website_url ?? '',
            city: brand.city ?? '',
            state: brand.state ?? '',
            description: brand.description ?? '',
            logo_path: brand.logo_path,
            source_url: brand.source_url,
            source_note: brand.source_note,
            status: brand.status as 'draft' | 'listed' | 'hidden',
          }}
        />
      </div>

      <section aria-labelledby="brand-products" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 id="brand-products" className="font-subhead text-base font-semibold text-brand-black">
            Products
          </h2>
          <Link
            href={`/admin/marketplace/directory/${brand.id}/products/new`}
            className="font-subhead text-sm font-semibold text-amber hover:text-light-gold"
          >
            Add Product
          </Link>
        </div>
        <div className="rounded-xl border border-charcoal/10 bg-white overflow-hidden">
          {(products ?? []).length === 0 ? (
            <p className="px-5 py-8 text-center font-body text-sm text-charcoal-soft">No products yet.</p>
          ) : (
            <ul className="divide-y divide-charcoal/5">
              {(products ?? []).map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                  <div>
                    <Link
                      href={`/admin/marketplace/directory/${brand.id}/products/${p.id}`}
                      className="font-subhead text-sm font-semibold text-brand-black hover:text-amber"
                    >
                      {p.name}
                      {p.size_text ? `, ${p.size_text}` : ''}
                    </Link>
                    <p className="font-body text-xs text-charcoal-soft">
                      {isProductDepartment(p.department) ? DEPARTMENT_LABELS[p.department] : p.department}
                      {p.product_type ? ` · ${p.product_type}` : ''} · {formatRange(p.price_low_cents, p.price_high_cents)}
                    </p>
                  </div>
                  <span className="font-body text-sm text-charcoal">{STATUS_LABEL[p.status] ?? p.status}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  )
}
