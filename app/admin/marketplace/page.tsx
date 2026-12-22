import type { Metadata } from 'next'
import Link from 'next/link'

import { requireAdmin } from '@/lib/admin/guard'
import { createServiceClient } from '@/lib/supabase/server'
import { isFeatureEnabled } from '@/lib/env'
import { marketplaceOverview } from '@/lib/admin/marketplaceOverview'
import { reviewQueueCounts } from '@/lib/marketplace/reviewQueue'
import { AdminEmpty, AdminTable } from '@/components/admin/AdminKit'
import { AdminStatusBadge } from '@/components/admin/AdminStatusBadge'
import { CARD_TITLE, CELL, PANEL } from '@/components/admin/adminClasses'
import { MarketplaceRows } from '@/components/admin/marketplace/MarketplaceRows'
import { MK_SECTION } from '@/components/admin/marketplace/look'
import { Disclosure } from '@/components/signed-in/kit/Disclosure'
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
  'font-subhead text-xs text-amber hover:text-light-gold look-new:inline-flex look-new:min-h-11 look-new:min-w-11 look-new:items-center look-new:md:justify-end look-new:text-sm look-new:font-semibold look-new:underline-offset-4 look-new:hover:text-amber look-new:hover:underline'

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

interface RecentRow {
  id: string
  name: string
  status: string
  global_slug: string | null
  listings: ListingRef
}

/** How many of the newest rows show before the rest fold away (new look). */
const FIRST = 5

/** The newest products or services: all 20 today, 5 and a fold in the new look. */
function RecentRows({
  noun,
  seller,
  base,
  rows,
  on,
}: {
  noun: 'Product' | 'Service'
  seller: string
  base: string
  rows: RecentRow[]
  on: boolean
}) {
  const id = `${noun.toLowerCase()}s-heading`
  const table = (list: RecentRow[], caption: string) => (
    <AdminTable
      caption={caption}
      showCaption={false}
      rows={list}
      rowKey={(r) => r.id}
      plain={PLAIN_TABLE}
      columns={[
        {
          key: 'name',
          head: noun,
          rowHeader: true,
          cell: (r) => <p className={CELL.name}>{r.name}</p>,
        },
        {
          key: 'listing',
          head: seller,
          hideBelow: 'md',
          cell: (r) => <ListingLink listing={r.listings} />,
        },
        {
          key: 'status',
          head: 'Status',
          cell: (r) => <AdminStatusBadge status={r.status} />,
        },
        {
          key: 'view',
          head: on ? 'Public Page' : 'View',
          align: 'right',
          cell: (r) =>
            r.status === 'active' &&
            r.global_slug && (
              <Link
                href={`${base}/${r.global_slug}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={on ? `View ${r.name}` : undefined}
                className={VIEW_LINK}
              >
                {on ? 'View' : 'View →'}
              </Link>
            ),
        },
      ]}
    />
  )
  const more = on ? rows.slice(FIRST) : []
  return (
    <section aria-labelledby={id}>
      <div className="flex items-center justify-between mb-3 look-new:flex-wrap look-new:gap-x-6 look-new:gap-y-1">
        <h2
          id={id}
          className={`font-subhead font-semibold text-brand-black text-base ${MK_SECTION}`}
        >
          {`Recent ${noun}s`}
        </h2>
        <Link href={base} target="_blank" rel="noopener noreferrer" className={VIEW_LINK}>
          {on ? `Open the Public ${noun}s Page` : 'View Public Marketplace →'}
        </Link>
      </div>
      {rows.length === 0 ? (
        <AdminEmpty
          heading="h3"
          compact
          title={`No ${noun}s Yet`}
          body={`New ${noun.toLowerCase()}s show here.`}
          plain={`No ${noun.toLowerCase()}s yet.`}
          plainBox="rounded-xl border border-charcoal/10 bg-white overflow-hidden px-5 py-8 text-center"
          plainBody="font-body text-sm text-charcoal-soft"
        />
      ) : (
        table(on ? rows.slice(0, FIRST) : rows, `Recent ${noun}s`)
      )}
      {more.length > 0 && (
        <div className="mt-3">
          <Disclosure label={`Show ${more.length} More`} item={`Recent ${noun}s`}>
            {table(more, `More Recent ${noun}s`)}
          </Disclosure>
        </div>
      )}
    </section>
  )
}

export default async function AdminMarketplacePage() {
  await requireAdmin()
  const on = isFeatureEnabled('signedInRefresh')
  const serviceClient = createServiceClient()

  const [{ data: products }, { data: services }, reviewCounts, overview] = await Promise.all([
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
    marketplaceOverview(serviceClient),
  ])

  return (
    <div className="space-y-8 max-w-5xl">
      <div>
        <PageHeader
          title="Marketplace"
          sub={
            on
              ? 'Decide what goes in the Shop, help with orders, and look after brands and stores.'
              : 'Products and services listed in The BLACQList Marketplace.'
          }
          plain={{ sub: 'font-body text-sm text-charcoal-soft mt-0.5' }}
        />
        {!on && (
          <nav aria-label="Marketplace Pages">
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
          </nav>
        )}
      </div>

      {/* What each Shop page is for, or today's review card (ticket 223) */}
      {on ? (
        <MarketplaceRows overview={overview} review={reviewCounts} />
      ) : (
        <section aria-labelledby="review-heading" className={`${PANEL} p-5`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="review-heading" className={`${CARD_TITLE} text-base`}>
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
                <dt className="font-subhead text-xs text-charcoal-soft uppercase tracking-wide">
                  {label}
                </dt>
                <dd className="font-headline text-3xl text-brand-black">
                  {count.toLocaleString()}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {/* Stats */}
      <div>
        {on && <h2 className={`${MK_SECTION} mb-3`}>In the Shop</h2>}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: 'Active Products', count: overview.products.active },
            { label: 'Draft Products', count: overview.products.draft },
            { label: 'Active Services', count: overview.services.active },
            { label: 'Draft Services', count: overview.services.draft },
          ].map(({ label, count }) => (
            <div key={label} className={`${PANEL} p-5`}>
              <p className="font-subhead text-xs text-charcoal-soft uppercase tracking-wide mb-1 look-new:text-sm look-new:normal-case look-new:tracking-normal look-new:text-charcoal">
                {label}
              </p>
              <p className="font-headline text-4xl text-brand-black look-new:font-medium look-new:tabular-nums look-new:text-ink">
                {count === null ? '—' : count.toLocaleString()}
              </p>
            </div>
          ))}
        </div>
      </div>

      <RecentRows
        noun="Product"
        seller="Vendor"
        base="/marketplace/products"
        rows={(products ?? []) as unknown as RecentRow[]}
        on={on}
      />
      <RecentRows
        noun="Service"
        seller="Provider"
        base="/marketplace/services"
        rows={(services ?? []) as unknown as RecentRow[]}
        on={on}
      />
    </div>
  )
}
