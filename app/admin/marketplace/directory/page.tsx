import type { Metadata } from 'next'
import Link from 'next/link'

import { requireAdmin } from '@/lib/admin/guard'
import { createServiceClient } from '@/lib/supabase/server'

import { BackLink, STATUS_LABEL } from './_back'

export const metadata: Metadata = { title: 'Brand Directory' }

// Ticket 211: Black-owned brands the Shop points to but doesn't sell for.
export default async function BrandDirectoryPage() {
  await requireAdmin()
  const db = createServiceClient()
  const { data: brands } = await db
    .from('directory_brands')
    .select('id, name, city, state, status, source_url, updated_at, directory_products(count)')
    .order('name')

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <BackLink href="/admin/marketplace" label="Marketplace" />
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-headline text-2xl text-brand-black">Brand Directory</h1>
            <p className="font-subhead text-sm text-charcoal-soft mt-0.5">
              Black-owned brands we point to but don’t sell for. Each needs a source before it’s Listed.
            </p>
          </div>
          <div className="flex items-center gap-4">
            <Link
              href="/admin/marketplace/directory/claims"
              className="font-subhead text-sm font-semibold text-amber hover:text-light-gold"
            >
              Brand Claims →
            </Link>
            <Link
              href="/admin/marketplace/stockists"
              className="font-subhead text-sm font-semibold text-amber hover:text-light-gold"
            >
              Stockists →
            </Link>
            <Link
              href="/admin/marketplace/directory/new"
              className="inline-flex h-10 items-center rounded-lg bg-brand-black px-4 font-subhead text-sm font-semibold text-white hover:bg-charcoal"
            >
              Add Brand
            </Link>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-charcoal/10 bg-white overflow-hidden">
        {(brands ?? []).length === 0 ? (
          <p className="px-5 py-8 text-center font-body text-sm text-charcoal-soft">No brands yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-charcoal/10 bg-[#f5f5f7]">
                {['Brand', 'Where', 'Products', 'Source', 'Status'].map((h) => (
                  <th
                    key={h}
                    className="px-5 py-3 text-left font-subhead text-xs font-semibold uppercase tracking-wide text-charcoal-soft"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-charcoal/5">
              {(brands ?? []).map((b) => {
                const count = (b.directory_products as unknown as { count: number }[] | null)?.[0]?.count ?? 0
                return (
                  <tr key={b.id} className="hover:bg-[#f5f5f7]/60">
                    <td className="px-5 py-3">
                      <Link
                        href={`/admin/marketplace/directory/${b.id}`}
                        className="font-subhead text-sm font-semibold text-brand-black hover:text-amber"
                      >
                        {b.name}
                      </Link>
                    </td>
                    <td className="px-5 py-3 font-body text-charcoal-soft">
                      {[b.city, b.state].filter(Boolean).join(', ') || '—'}
                    </td>
                    <td className="px-5 py-3 font-body text-charcoal-soft">{count}</td>
                    <td className="px-5 py-3 font-body text-charcoal-soft">{b.source_url ? 'Yes' : 'Missing'}</td>
                    <td className="px-5 py-3 font-body text-charcoal">{STATUS_LABEL[b.status] ?? b.status}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
