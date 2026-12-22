import type { Metadata } from 'next'
import Link from 'next/link'

import { requireAdmin } from '@/lib/admin/guard'
import { createServiceClient } from '@/lib/supabase/server'
import { reviewQueueCounts } from '@/lib/marketplace/reviewQueue'
import { AdminEmpty, AdminTable } from '@/components/admin/AdminKit'
import { AdminStatusBadge } from '@/components/admin/AdminStatusBadge'
import { CARD_TITLE, CELL, PANEL } from '@/components/admin/adminClasses'
import { MK_LINK, MK_LINK_ROW } from '@/components/admin/marketplace/look'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'

export const metadata: Metadata = { title: 'Marketplace' }

type ListingRef = { name: string; slug: string } | null

const PLAIN_TABLE = {
  headRow: 'border-b border-charcoal/10 bg-[#f5f5f7]',
  head: 'px-5 py-3 font-subhead text-xs font-semibold text-charcoal-soft uppercase tracking-wide',
  cell: 'px-5 py-3',
  row: 'hover:bg-[#f5f5f7]/60 transition-colors',
}

const VIEW_LINK =
  'font-subhead text-xs text-amber hover:text-light-gold look-new:inline-flex look-new:min-h-11 look-new:items-center look-new:text-sm look-new:font-semibold look-new:underline-offset-4 look-new:hover:text-amber look-new:hover:underline'

function ListingLink({ listing }: { listing: ListingRef }) {
  if (!listing) return null
  return (
    <Link
      href={`/vendors/${listing.slug}`}
      className="font-body text-xs text-charcoal-soft hover:text-charcoal look-new:inline-flex look-new:min-h-11 look-new:items-center look-new:font-subhead look-new:text-sm look-new:text-charcoal look-new:underline look-new:underline-offset-4"
      target="_blank"
    >
      {listing.name}
    </Link>
  )
}

export default async function AdminMarketplacePage() {
  await requireAdmin()
  const serviceClient = createServiceClient()

  const [{ data: products }, { data: services }, reviewCounts] = await Promise.all([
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
    // Ticket 223: the Shop's review queue.
    reviewQueueCounts(serviceClient),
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
      <div>
        <PageHeader
          title="Marketplace"
          sub="Products and services listed in The BLACQList Marketplace."
          plain={{ sub: 'font-body text-sm text-charcoal-soft mt-0.5' }}
        />
        <nav aria-label="Marketplace Pages" className={MK_LINK_ROW}>
          <Link
            href="/admin/marketplace/directory"
            className={`mt-2 inline-block font-subhead text-sm font-semibold text-amber hover:text-light-gold ${MK_LINK}`}
          >
            Brand Directory →
          </Link>
          <Link
            href="/admin/marketplace/directory/claims"
            className={`mt-2 ml-4 inline-block font-subhead text-sm font-semibold text-amber hover:text-light-gold ${MK_LINK}`}
          >
            Brand Claims →
          </Link>
          <Link
            href="/admin/marketplace/stockists"
            className={`mt-2 ml-4 inline-block font-subhead text-sm font-semibold text-amber hover:text-light-gold ${MK_LINK}`}
          >
            Stockists →
          </Link>
          <Link
            href="/admin/marketplace/orders"
            className={`mt-2 ml-4 inline-block font-subhead text-sm font-semibold text-amber hover:text-light-gold ${MK_LINK}`}
          >
            Shop Orders →
          </Link>
          <Link
            href="/admin/marketplace/cases"
            className={`mt-2 ml-4 inline-block font-subhead text-sm font-semibold text-amber hover:text-light-gold ${MK_LINK}`}
          >
            Cases and Disputes →
          </Link>
        </nav>
      </div>

      {/* Product review queue (ticket 223) */}
      <section aria-labelledby="review-heading" className={`${PANEL} p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="review-heading" className={`${CARD_TITLE} text-base`}>
            Product Review
          </h2>
          <Link
            href="/admin/marketplace/review"
            className={`font-subhead text-sm font-semibold text-amber hover:text-light-gold ${MK_LINK}`}
          >
            Open the Queue →
          </Link>
        </div>
        <dl className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: 'To Review', count: reviewCounts.toReview },
            { label: 'Waiting on Seller', count: reviewCounts.waitingOnSeller },
            { label: 'Reported Products', count: reviewCounts.reportedProducts },
            { label: 'Held Photos', count: reviewCounts.heldPhotos },
          ].map(({ label, count }) => (
            <div key={label}>
              <dt className="font-subhead text-xs text-charcoal-soft uppercase tracking-wide look-new:text-sm look-new:normal-case look-new:tracking-normal look-new:text-charcoal">
                {label}
              </dt>
              <dd className="font-headline text-3xl text-brand-black look-new:font-medium look-new:tabular-nums look-new:text-ink">
                {count.toLocaleString()}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Active Products', count: productCounts.active },
          { label: 'Draft Products', count: productCounts.draft },
          { label: 'Active Services', count: serviceCounts.active },
          { label: 'Draft Services', count: serviceCounts.draft },
        ].map(({ label, count }) => (
          <div key={label} className={`${PANEL} p-5`}>
            <p className="font-subhead text-xs text-charcoal-soft uppercase tracking-wide mb-1 look-new:text-sm look-new:normal-case look-new:tracking-normal look-new:text-charcoal">
              {label}
            </p>
            <p className="font-headline text-4xl text-brand-black look-new:font-medium look-new:tabular-nums look-new:text-ink">
              {count.toLocaleString()}
            </p>
          </div>
        ))}
      </div>

      {/* Recent products */}
      <section aria-labelledby="products-heading">
        <div className="flex items-center justify-between mb-3">
          <h2 id="products-heading" className={`${CARD_TITLE} text-base`}>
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
          <AdminEmpty
            heading="h3"
            compact
            title="No Products Yet"
            body="New products show here."
            plain="No products yet."
            plainBox="rounded-xl border border-charcoal/10 bg-white overflow-hidden px-5 py-8 text-center"
            plainBody="font-body text-sm text-charcoal-soft"
          />
        ) : (
          <AdminTable
            caption="Recent Products"
            showCaption={false}
            rows={products ?? []}
            rowKey={(p) => p.id}
            plain={PLAIN_TABLE}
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
                hideBelow: 'md',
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
          <h2 id="services-heading" className={`${CARD_TITLE} text-base`}>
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
          <AdminEmpty
            heading="h3"
            compact
            title="No Services Yet"
            body="New services show here."
            plain="No services yet."
            plainBox="rounded-xl border border-charcoal/10 bg-white overflow-hidden px-5 py-8 text-center"
            plainBody="font-body text-sm text-charcoal-soft"
          />
        ) : (
          <AdminTable
            caption="Recent Services"
            showCaption={false}
            rows={services ?? []}
            rowKey={(s) => s.id}
            plain={PLAIN_TABLE}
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
                hideBelow: 'md',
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
