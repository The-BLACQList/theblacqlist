import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import {
  MK_CARD,
  MK_LINK,
  MK_META,
  MK_NONE,
  MK_SECTION,
} from '@/components/admin/marketplace/look'
import { ADMIN_SECONDARY, PANEL } from '@/components/admin/adminClasses'
import { AdminEmpty } from '@/components/admin/AdminKit'
import { FOCUS_RING } from '@/components/account/refresh/look'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { requireAdmin } from '@/lib/admin/guard'
import { DEPARTMENT_LABELS, isProductDepartment } from '@/lib/marketplace/departments'
import { createServiceClient } from '@/lib/supabase/server'
import { BrandForm } from '@/components/admin/directory/BrandForm'

import { DirectoryStatus, formatRange } from '../_back'

export const metadata: Metadata = { title: 'Edit Brand' }

export default async function EditBrandPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin()
  const { id } = await params
  const db = createServiceClient()
  const [{ data: brand }, { data: products }] = await Promise.all([
    db.from('directory_brands').select('*').eq('id', id).maybeSingle(),
    db
      .from('directory_products')
      .select(
        'id, name, department, product_type, price_low_cents, price_high_cents, size_text, status'
      )
      .eq('brand_id', id)
      .order('name'),
  ])
  if (!brand) notFound()

  return (
    <div className="max-w-3xl space-y-8">
      <PageHeader
        title={brand.name}
        back={{ href: '/admin/marketplace/directory', label: 'Brand Directory' }}
        plain={{ back: 'arrow' }}
      />

      <div
        className={`rounded-xl border border-charcoal/10 bg-white p-6 look-new:max-md:p-5 ${MK_CARD}`}
      >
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
        <div className="flex items-center justify-between look-new:flex-wrap look-new:gap-3">
          <h2
            id="brand-products"
            className={`font-subhead text-base font-semibold text-brand-black ${MK_SECTION}`}
          >
            Products
          </h2>
          <Link
            href={`/admin/marketplace/directory/${brand.id}/products/new`}
            className={`font-subhead text-sm font-semibold text-amber hover:text-light-gold look-new:inline-flex look-new:items-center look-new:border look-new:hover:text-ink ${ADMIN_SECONDARY} ${FOCUS_RING}`}
          >
            Add Product
          </Link>
        </div>
        {(products ?? []).length === 0 ? (
          <AdminEmpty
            heading="h3"
            compact
            title="No Products Yet"
            body="Add the products this brand is known for."
            plain="No products yet."
            {...MK_NONE}
          />
        ) : (
          <div className={`${PANEL} overflow-hidden`}>
            <ul className="divide-y divide-charcoal/5 look-new:divide-[#E7E6EB]">
              {(products ?? []).map((p) => (
                <li
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-5 py-3"
                >
                  <div>
                    <Link
                      href={`/admin/marketplace/directory/${brand.id}/products/${p.id}`}
                      className={`font-subhead text-sm font-semibold text-brand-black hover:text-amber ${MK_LINK}`}
                    >
                      {p.name}
                      {p.size_text ? `, ${p.size_text}` : ''}
                    </Link>
                    <p className={`font-body text-xs text-charcoal-soft ${MK_META}`}>
                      {isProductDepartment(p.department)
                        ? DEPARTMENT_LABELS[p.department]
                        : p.department}
                      {p.product_type ? ` · ${p.product_type}` : ''} ·{' '}
                      {formatRange(p.price_low_cents, p.price_high_cents)}
                    </p>
                  </div>
                  <DirectoryStatus status={p.status} plain="text-sm" />
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  )
}
