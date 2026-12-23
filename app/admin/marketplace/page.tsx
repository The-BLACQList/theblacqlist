import type { Metadata } from 'next'
import Link from 'next/link'

import { requireAdmin } from '@/lib/admin/guard'
import { createServiceClient } from '@/lib/supabase/server'
import { AdminEmpty, AdminTable } from '@/components/admin/AdminKit'
import { AdminStatusBadge } from '@/components/admin/AdminStatusBadge'
import { CARD_TITLE, CELL, PANEL } from '@/components/admin/adminClasses'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'

export const metadata: Metadata = { title: 'Marketplace' }

type ListingRef = { name: string; slug: string } | null

const VIEW_LINK =
  'font-subhead text-amber inline-flex min-h-11 items-center text-sm font-semibold underline-offset-4 hover:text-amber hover:underline'

function ListingLink({ listing }: { listing: ListingRef }) {
  if (!listing) return null
  return (
    <Link
      href={`/vendors/${listing.slug}`}
      className="hover:text-charcoal inline-flex min-h-11 items-center font-subhead text-sm text-charcoal underline underline-offset-4"
      target="_blank"
    >
      {listing.name}
    </Link>
  )
}

export default async function AdminMarketplacePage() {
  await requireAdmin()
  const serviceClient = createServiceClient()

  const [{ data: products }, { data: services }] = await Promise.all([
    serviceClient
      .from('marketplace_products')
      .select('id, name, status, global_slug, listing_id, created_at, listings(name, slug)')
      .order('created_at', { ascending: false })
      .limit(20),
    serviceClient
      .from('marketplace_services')
      .select('id, name, status, global_slug, listing_id, created_at, listings(name, slug)')
      .order('created_at', { ascending: false })
      .limit(20),
  ])

  const productCounts = {
    active: (products ?? []).filter((p) => p.status === 'active').length,
    draft: (products ?? []).filter((p) => p.status === 'draft').length,
    archived: (products ?? []).filter((p) => p.status === 'archived').length,
    total: (products ?? []).length,
  }

  const serviceCounts = {
    active: (services ?? []).filter((s) => s.status === 'active').length,
    draft: (services ?? []).filter((s) => s.status === 'draft').length,
    archived: (services ?? []).filter((s) => s.status === 'archived').length,
    total: (services ?? []).length,
  }

  return (
    <div className="space-y-8 max-w-5xl">
      <PageHeader
        title="Marketplace"
        sub="Products and services listed in The BLACQList Marketplace."
      />

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Active Products', count: productCounts.active },
          { label: 'Draft Products', count: productCounts.draft },
          { label: 'Active Services', count: serviceCounts.active },
          { label: 'Draft Services', count: serviceCounts.draft },
        ].map(({ label, count }) => (
          <div key={label} className={`${PANEL} p-5`}>
            <p className="font-subhead mb-1 text-sm normal-case tracking-normal text-charcoal">
              {label}
            </p>
            <p className="font-headline text-4xl font-medium tabular-nums text-ink">
              {count.toLocaleString()}
            </p>
          </div>
        ))}
      </div>

      {/* Recent products */}
      <section aria-labelledby="products-heading">
        <div className="flex items-center justify-between mb-3">
          <h2 id="products-heading" className={`${CARD_TITLE}`}>
            Recent Products
          </h2>
          <Link
            href="/marketplace/products"
            target="_blank"
            rel="noopener noreferrer"
            className={VIEW_LINK}
          >
            View Public Marketplace →
          </Link>
        </div>
        {(products ?? []).length === 0 ? (
          <AdminEmpty heading="h3" compact title="No Products Yet" body="New products show here." />
        ) : (
          <AdminTable
            caption="Recent Products"
            showCaption={false}
            rows={products ?? []}
            rowKey={(p) => p.id}
            columns={[
              {
                key: 'name',
                head: 'Product',
                rowHeader: true,
                cell: (p) => <p className={CELL.name}>{p.name}</p>,
              },
              {
                key: 'listing',
                head: 'Vendor',
                cell: (p) => <ListingLink listing={p.listings as ListingRef} />,
              },
              {
                key: 'status',
                head: 'Status',
                cell: (p) => <AdminStatusBadge status={p.status} />,
              },
              {
                key: 'view',
                head: 'View',
                align: 'right',
                cell: (p) =>
                  p.status === 'active' &&
                  p.global_slug && (
                    <Link
                      href={`/marketplace/products/${p.global_slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={VIEW_LINK}
                    >
                      View →
                    </Link>
                  ),
              },
            ]}
          />
        )}
      </section>

      {/* Recent services */}
      <section aria-labelledby="services-heading">
        <div className="flex items-center justify-between mb-3">
          <h2 id="services-heading" className={`${CARD_TITLE}`}>
            Recent Services
          </h2>
          <Link
            href="/marketplace/services"
            target="_blank"
            rel="noopener noreferrer"
            className={VIEW_LINK}
          >
            View Public Marketplace →
          </Link>
        </div>
        {(services ?? []).length === 0 ? (
          <AdminEmpty heading="h3" compact title="No Services Yet" body="New services show here." />
        ) : (
          <AdminTable
            caption="Recent Services"
            showCaption={false}
            rows={services ?? []}
            rowKey={(s) => s.id}
            columns={[
              {
                key: 'name',
                head: 'Service',
                rowHeader: true,
                cell: (s) => <p className={CELL.name}>{s.name}</p>,
              },
              {
                key: 'listing',
                head: 'Provider',
                cell: (s) => <ListingLink listing={s.listings as ListingRef} />,
              },
              {
                key: 'status',
                head: 'Status',
                cell: (s) => <AdminStatusBadge status={s.status} />,
              },
              {
                key: 'view',
                head: 'View',
                align: 'right',
                cell: (s) =>
                  s.status === 'active' &&
                  s.global_slug && (
                    <Link
                      href={`/marketplace/services/${s.global_slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={VIEW_LINK}
                    >
                      View →
                    </Link>
                  ),
              },
            ]}
          />
        )}
      </section>
    </div>
  )
}
