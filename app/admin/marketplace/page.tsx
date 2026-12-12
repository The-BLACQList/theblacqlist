import type { Metadata } from 'next'
import Link from 'next/link'

import { requireAdmin } from '@/lib/admin/guard'
import { createServiceClient } from '@/lib/supabase/server'
import { reviewQueueCounts } from '@/lib/marketplace/reviewQueue'
import { AdminStatusBadge } from '@/components/admin/AdminStatusBadge'

export const metadata: Metadata = { title: 'Marketplace' }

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

  type ListingRef = { name: string; slug: string } | null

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
        <h1 className="font-headline text-2xl text-brand-black">Marketplace</h1>
        <p className="font-body text-sm text-charcoal-soft mt-0.5">
          Products and services listed in The BLACQList Marketplace.
        </p>
        <Link
          href="/admin/marketplace/directory"
          className="mt-2 inline-block font-subhead text-sm font-semibold text-amber hover:text-light-gold"
        >
          Brand Directory →
        </Link>
        <Link
          href="/admin/marketplace/directory/claims"
          className="mt-2 ml-4 inline-block font-subhead text-sm font-semibold text-amber hover:text-light-gold"
        >
          Brand Claims →
        </Link>
        <Link
          href="/admin/marketplace/stockists"
          className="mt-2 ml-4 inline-block font-subhead text-sm font-semibold text-amber hover:text-light-gold"
        >
          Stockists →
        </Link>
        <Link
          href="/admin/marketplace/orders"
          className="mt-2 ml-4 inline-block font-subhead text-sm font-semibold text-amber hover:text-light-gold"
        >
          Shop Orders →
        </Link>
        <Link
          href="/admin/marketplace/cases"
          className="mt-2 ml-4 inline-block font-subhead text-sm font-semibold text-amber hover:text-light-gold"
        >
          Cases and Disputes →
        </Link>
      </div>

      {/* Product review queue (ticket 223) */}
      <section aria-labelledby="review-heading" className="rounded-xl border border-charcoal/10 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="review-heading" className="font-subhead text-base font-semibold text-brand-black">
            Product Review
          </h2>
          <Link
            href="/admin/marketplace/review"
            className="font-subhead text-sm font-semibold text-amber hover:text-light-gold"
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
              <dt className="font-subhead text-xs text-charcoal-soft uppercase tracking-wide">{label}</dt>
              <dd className="font-headline text-3xl text-brand-black">{count.toLocaleString()}</dd>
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
          <div key={label} className="rounded-xl border border-charcoal/10 bg-white p-5">
            <p className="font-subhead text-xs text-charcoal-soft uppercase tracking-wide mb-1">
              {label}
            </p>
            <p className="font-headline text-4xl text-brand-black">{count.toLocaleString()}</p>
          </div>
        ))}
      </div>

      {/* Recent products */}
      <section aria-labelledby="products-heading">
        <div className="flex items-center justify-between mb-3">
          <h2
            id="products-heading"
            className="font-subhead text-base font-semibold text-brand-black"
          >
            Recent Products
          </h2>
          <Link
            href="/marketplace/products"
            target="_blank"
            rel="noopener noreferrer"
            className="font-subhead text-xs text-amber hover:text-light-gold"
          >
            View Public Marketplace →
          </Link>
        </div>
        <div className="rounded-xl border border-charcoal/10 bg-white overflow-hidden">
          {(products ?? []).length === 0 ? (
            <p className="px-5 py-8 font-body text-sm text-charcoal-soft text-center">
              No products yet.
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-charcoal/10 bg-[#f5f5f7]">
                  <th className="px-5 py-3 text-left font-subhead text-xs font-semibold text-charcoal-soft uppercase tracking-wide">
                    Product
                  </th>
                  <th className="px-5 py-3 text-left font-subhead text-xs font-semibold text-charcoal-soft uppercase tracking-wide hidden md:table-cell">
                    Vendor
                  </th>
                  <th className="px-5 py-3 text-left font-subhead text-xs font-semibold text-charcoal-soft uppercase tracking-wide">
                    Status
                  </th>
                  <th className="px-5 py-3 text-right font-subhead text-xs font-semibold text-charcoal-soft uppercase tracking-wide">
                    View
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-charcoal/5">
                {(products ?? []).map((p) => {
                  const listing = p.listings as ListingRef
                  return (
                    <tr key={p.id} className="hover:bg-[#f5f5f7]/60 transition-colors">
                      <td className="px-5 py-3">
                        <p className="font-subhead text-sm font-semibold text-brand-black">
                          {p.name}
                        </p>
                      </td>
                      <td className="px-5 py-3 hidden md:table-cell">
                        {listing && (
                          <Link
                            href={`/vendors/${listing.slug}`}
                            className="font-body text-xs text-charcoal-soft hover:text-charcoal"
                            target="_blank"
                          >
                            {listing.name}
                          </Link>
                        )}
                      </td>
                      <td className="px-5 py-3">
                        <AdminStatusBadge status={p.status} />
                      </td>
                      <td className="px-5 py-3 text-right">
                        {p.status === 'active' && p.global_slug && (
                          <Link
                            href={`/marketplace/products/${p.global_slug}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-subhead text-xs text-amber hover:text-light-gold"
                          >
                            View →
                          </Link>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* Recent services */}
      <section aria-labelledby="services-heading">
        <div className="flex items-center justify-between mb-3">
          <h2
            id="services-heading"
            className="font-subhead text-base font-semibold text-brand-black"
          >
            Recent Services
          </h2>
          <Link
            href="/marketplace/services"
            target="_blank"
            rel="noopener noreferrer"
            className="font-subhead text-xs text-amber hover:text-light-gold"
          >
            View Public Marketplace →
          </Link>
        </div>
        <div className="rounded-xl border border-charcoal/10 bg-white overflow-hidden">
          {(services ?? []).length === 0 ? (
            <p className="px-5 py-8 font-body text-sm text-charcoal-soft text-center">
              No services yet.
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-charcoal/10 bg-[#f5f5f7]">
                  <th className="px-5 py-3 text-left font-subhead text-xs font-semibold text-charcoal-soft uppercase tracking-wide">
                    Service
                  </th>
                  <th className="px-5 py-3 text-left font-subhead text-xs font-semibold text-charcoal-soft uppercase tracking-wide hidden md:table-cell">
                    Provider
                  </th>
                  <th className="px-5 py-3 text-left font-subhead text-xs font-semibold text-charcoal-soft uppercase tracking-wide">
                    Status
                  </th>
                  <th className="px-5 py-3 text-right font-subhead text-xs font-semibold text-charcoal-soft uppercase tracking-wide">
                    View
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-charcoal/5">
                {(services ?? []).map((s) => {
                  const listing = s.listings as ListingRef
                  return (
                    <tr key={s.id} className="hover:bg-[#f5f5f7]/60 transition-colors">
                      <td className="px-5 py-3">
                        <p className="font-subhead text-sm font-semibold text-brand-black">
                          {s.name}
                        </p>
                      </td>
                      <td className="px-5 py-3 hidden md:table-cell">
                        {listing && (
                          <Link
                            href={`/vendors/${listing.slug}`}
                            className="font-body text-xs text-charcoal-soft hover:text-charcoal"
                            target="_blank"
                          >
                            {listing.name}
                          </Link>
                        )}
                      </td>
                      <td className="px-5 py-3">
                        <AdminStatusBadge status={s.status} />
                      </td>
                      <td className="px-5 py-3 text-right">
                        {s.status === 'active' && s.global_slug && (
                          <Link
                            href={`/marketplace/services/${s.global_slug}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-subhead text-xs text-amber hover:text-light-gold"
                          >
                            View →
                          </Link>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  )
}
