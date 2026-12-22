import type { Metadata } from 'next'
import Link from 'next/link'

import { FOCUS_RING } from '@/components/account/refresh/look'
import { ADMIN_PRIMARY } from '@/components/admin/adminClasses'
import { AdminEmpty, AdminTable } from '@/components/admin/AdminKit'
import { MK_LINK, MK_LINK_SM, MK_NONE, MK_TABLE } from '@/components/admin/marketplace/look'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { requireAdmin } from '@/lib/admin/guard'
import { isFeatureEnabled } from '@/lib/env'
import { createServiceClient } from '@/lib/supabase/server'

import { DirectoryStatus } from './_back'

export const metadata: Metadata = { title: 'Brand Directory' }

const SOFT = 'font-body text-charcoal-soft look-new:font-subhead look-new:text-charcoal'

// Ticket 211: Black-owned brands the Shop points to but doesn't sell for.
export default async function BrandDirectoryPage() {
  await requireAdmin()
  const on = isFeatureEnabled('signedInRefresh')
  const db = createServiceClient()
  const { data: brands } = await db
    .from('directory_brands')
    .select('id, name, city, state, status, source_url, updated_at, directory_products(count)')
    .order('name')
  const rows = brands ?? []

  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader
        title="Brand Directory"
        sub="Black-owned brands we point to but don’t sell for. Each needs a source before it’s Listed."
        back={{ href: '/admin/marketplace', label: 'Marketplace' }}
        plain={{ back: 'arrow', wrap: 'flex flex-wrap items-end justify-between gap-3' }}
        actions={
          <div className="flex items-center gap-4 look-new:flex-wrap look-new:gap-x-6 look-new:gap-y-2">
            <Link
              href="/admin/marketplace/directory/claims"
              className={`font-subhead text-sm font-semibold text-amber hover:text-light-gold ${MK_LINK}`}
            >
              Brand Claims
              <span aria-hidden="true" className="look-new:hidden">
                {' '}
                →
              </span>
            </Link>
            <Link
              href="/admin/marketplace/stockists"
              className={`font-subhead text-sm font-semibold text-amber hover:text-light-gold ${MK_LINK}`}
            >
              Stockists
              <span aria-hidden="true" className="look-new:hidden">
                {' '}
                →
              </span>
            </Link>
            <Link
              href="/admin/marketplace/directory/new"
              className={`inline-flex h-10 items-center rounded-lg bg-brand-black px-4 font-subhead text-sm font-semibold text-white hover:bg-charcoal ${ADMIN_PRIMARY} ${FOCUS_RING}`}
            >
              Add Brand
            </Link>
          </div>
        }
      />

      {rows.length === 0 ? (
        <AdminEmpty
          title="No Brands Yet"
          body="Add a brand to point shoppers to it."
          plain="No brands yet."
          {...MK_NONE}
        />
      ) : (
        <AdminTable
          caption="All Brands"
          rows={rows}
          rowKey={(b) => b.id}
          plain={{ ...MK_TABLE, row: 'hover:bg-[#f5f5f7]/60' }}
          columns={[
            {
              key: 'brand',
              head: 'Brand',
              rowHeader: true,
              cell: (b) => (
                <Link
                  href={`/admin/marketplace/directory/${b.id}`}
                  className={`font-subhead text-sm font-semibold text-brand-black hover:text-amber ${MK_LINK_SM}`}
                >
                  {b.name}
                </Link>
              ),
            },
            {
              key: 'where',
              head: 'Where',
              cell: (b) => (
                <span className={SOFT}>
                  {[b.city, b.state].filter(Boolean).join(', ') || (on ? 'Not Given' : '—')}
                </span>
              ),
            },
            {
              key: 'products',
              head: 'Products',
              cell: (b) => (
                <span className={SOFT}>
                  {(b.directory_products as unknown as { count: number }[] | null)?.[0]?.count ?? 0}
                </span>
              ),
            },
            {
              key: 'source',
              head: 'Source',
              cell: (b) => <span className={SOFT}>{b.source_url ? 'Yes' : 'Missing'}</span>,
            },
            {
              key: 'status',
              head: 'Status',
              cell: (b) => <DirectoryStatus status={b.status} />,
            },
          ]}
        />
      )}
    </div>
  )
}
