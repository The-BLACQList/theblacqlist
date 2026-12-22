import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'

import { OwnerBrandForm, OwnerProductForm } from '@/components/dashboard/brand/OwnerBrandForms'
import { Card } from '@/components/signed-in/kit/Card'
import { EmptyState } from '@/components/signed-in/kit/EmptyState'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { BTN_SECONDARY, PAGE } from '@/components/signed-in/member/look'
import { WhereToBuy } from '@/components/marketplace/stockists/WhereToBuy'
import { getOwnerSession } from '@/lib/dashboard/guard'
import { isFeatureEnabled } from '@/lib/env'
import { ownedBrand } from '@/lib/marketplace/brandClaims'
import { createServiceClient } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Your Brand' }

// Ticket 212: the approved claimant keeps their directory brand current.
export default async function YourBrandPage({ params }: { params: Promise<{ brandId: string }> }) {
  if (!isFeatureEnabled('marketplaceOpen')) notFound()
  const owner = await getOwnerSession()
  if (!owner) redirect('/sign-in?next=/dashboard')
  const { brandId } = await params

  const db = createServiceClient()
  const brand = await ownedBrand(db, owner.user.id, brandId)
  if (!brand) notFound()
  const { data: products } = await db
    .from('directory_products')
    .select('id, name, description, size_text, price_low_cents, price_high_cents')
    .eq('brand_id', brand.id)
    .order('name')

  if (isFeatureEnabled('signedInRefresh')) {
    const list = products ?? []
    return (
      <div className={PAGE} data-testid="brand-view">
        <PageHeader
          eyebrow="My Business"
          title={brand.name}
          sub="Keep your brand current on The BLACQList. Shoppers see these details on its products."
          back={{ href: '/dashboard', label: 'Home' }}
        />
        <Card title="Brand Details" titleId="brand-details">
          <OwnerBrandForm brand={brand} />
        </Card>
        <section aria-labelledby="brand-products" className="grid gap-4">
          <h2
            id="brand-products"
            className="font-headline text-2xl font-medium leading-tight tracking-normal text-ink md:text-[28px]"
          >
            Products, Prices and Stores
          </h2>
          {list.length === 0 ? (
            <EmptyState
              title="No Products on This Brand Yet"
              body="Write to us and we will add the first one."
              actions={
                <Link href="/contact" className={BTN_SECONDARY}>
                  Contact Us
                </Link>
              }
            />
          ) : (
            list.map((p) => (
              <Card key={p.id}>
                <OwnerProductForm brandId={brand.id} product={p} />
                <div className="mt-6 border-t border-[#E7E6EB] pt-6">
                  <WhereToBuy
                    product={{ kind: 'directory', id: p.id }}
                    returnPath={`/dashboard/brand/${brand.id}`}
                    compact
                  />
                </div>
              </Card>
            ))
          )}
        </section>
      </div>
    )
  }

  return (
    <div className="max-w-3xl space-y-8">
      <div>
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 font-subhead text-xs font-semibold text-charcoal-soft hover:text-amber mb-4 transition-colors"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Dashboard
        </Link>
        <h1 className="font-headline text-2xl text-brand-black">{brand.name}</h1>
        <p className="font-body text-sm text-charcoal-soft mt-1">
          Keep your brand current on The BLACQList. Shoppers see these details on its products.
        </p>
      </div>

      <section className="space-y-4">
        <h2 className="font-subhead text-lg font-semibold text-brand-black">Brand Details</h2>
        <div className="rounded-xl border border-charcoal/10 bg-white p-5">
          <OwnerBrandForm brand={brand} />
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="font-subhead text-lg font-semibold text-brand-black">
          Products, Prices and Stores
        </h2>
        {(products ?? []).length === 0 ? (
          <p className="font-body text-sm text-charcoal-soft">
            No products on this brand yet. To add one,{' '}
            <Link
              href="/contact"
              className="font-semibold text-amber underline-offset-2 hover:underline"
            >
              contact us
            </Link>
            .
          </p>
        ) : (
          (products ?? []).map((p) => (
            <div key={p.id} className="space-y-5 rounded-xl border border-charcoal/10 bg-white p-5">
              <OwnerProductForm brandId={brand.id} product={p} />
              <div className="border-t border-charcoal/10 pt-4">
                <WhereToBuy
                  product={{ kind: 'directory', id: p.id }}
                  returnPath={`/dashboard/brand/${brand.id}`}
                  compact
                />
              </div>
            </div>
          ))
        )}
      </section>
    </div>
  )
}
