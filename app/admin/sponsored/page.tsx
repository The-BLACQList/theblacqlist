import Link from 'next/link'
import type { Metadata } from 'next'
import { Plus } from 'lucide-react'
import { requireAdmin } from '@/lib/admin/guard'
import { createClient } from '@/lib/supabase/server'
import {
  effectiveSponsoredStatus,
  isCancelable,
  SPONSORED_STATUS_LABEL,
  type SponsoredEffectiveStatus,
} from '@/lib/listings/sponsoredStatus'
import { AdminCount, AdminEmpty, AdminTable } from '@/components/admin/AdminKit'
import { ADMIN_PRIMARY, SECTION } from '@/components/admin/adminClasses'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { StatusPill } from '@/components/signed-in/kit/StatusPill'
import { CancelPlacementButton } from './CancelPlacementButton'
import { isFeatureEnabled } from '@/lib/env'
import { Words } from '@/components/admin/refresh/form'

export const metadata: Metadata = { title: 'Sponsored Placements | Admin' }

type PlacementRow = {
  id: string
  position: number | null
  status: string
  starts_at: string | null
  ends_at: string | null
  listings: { id: string; name: string; slug: string } | null
  cities: { name: string } | null
  categories: { name: string } | null
}

type Delivery = { impressions: number; clicks: number }

/**
 * null means the delivery numbers could not be read at all — the RPC is
 * missing or errored. Those rows render "—", never "0". A zero here would be a
 * fabricated measurement: it reads as "we served this and nobody looked",
 * which is a very different thing to tell a sponsor than "we don't know yet".
 */
type DeliveryMap = Map<string, Delivery> | null

type Row = PlacementRow & { effective: SponsoredEffectiveStatus }

const SOFT = 'text-charcoal-soft look-new:text-charcoal'

function PlacementTable({
  name,
  items,
  delivery,
  cancelable = false,
}: {
  name: string
  items: Row[]
  delivery: DeliveryMap
  cancelable?: boolean
}) {
  if (items.length === 0) {
    return (
      <AdminEmpty
        heading="h3"
        compact
        title={`No ${name} Placements`}
        body="New placements show here."
        plain="None"
        plainBox="px-1 py-3"
        plainBody="font-body text-sm text-charcoal-soft"
      />
    )
  }
  return (
    <AdminTable
      caption={`${name} Placements`}
      showCaption={false}
      rows={items}
      rowKey={(row) => row.id}
      plain={{
        panel: 'rounded-xl border border-charcoal/10 overflow-hidden',
        table: 'w-full text-sm font-body',
        headRow: 'border-b border-charcoal/10 bg-pale-lavender/30',
        head: 'px-4 py-2.5 font-subhead text-xs font-semibold text-charcoal-soft uppercase tracking-wide',
        row: 'hover:bg-pale-lavender/20 transition-colors',
      }}
      columns={[
        {
          key: 'listing',
          head: 'Listing',
          rowHeader: true,
          cell: (row) => (
            <span className="text-brand-black font-medium look-new:font-semibold">
              {row.listings?.name ?? <Words today="—">Listing Removed</Words>}
            </span>
          ),
        },
        {
          key: 'city',
          head: 'City',
          cell: (row) => <span className={SOFT}>{row.cities?.name ?? <Words today="All cities">All Cities</Words>}</span>,
        },
        {
          key: 'category',
          head: 'Category',
          cell: (row) => <span className={SOFT}>{row.categories?.name ?? <Words today="All categories">All Categories</Words>}</span>,
        },
        {
          key: 'position',
          head: isFeatureEnabled('signedInRefresh') ? 'Position' : 'Pos.',
          cell: (row) => <span className={SOFT}>{row.position ?? <Words today="—">Not Set</Words>}</span>,
        },
        {
          key: 'dates',
          head: 'Dates',
          cellClass: 'text-xs whitespace-nowrap look-new:text-sm',
          cell: (row) => (
            <span className={SOFT}>
              {fmt(row.starts_at)} <Words today="→">to</Words> {fmt(row.ends_at)}
            </span>
          ),
        },
        {
          key: 'status',
          head: 'Status',
          cell: (row) => (
            <StatusPill
              status={row.effective}
              label={SPONSORED_STATUS_LABEL[row.effective]}
              kind={row.effective === 'active' ? 'done' : 'plain'}
              plain={`inline-block px-2 py-0.5 rounded-full font-subhead text-[11px] font-semibold ${statusClass(row.effective)}`}
            />
          ),
        },
        {
          key: 'impressions',
          head: isFeatureEnabled('signedInRefresh') ? 'Times Shown' : 'Impr.',
          align: 'right',
          cell: (row) => (
            <span className={`${SOFT} tabular-nums`}>
              {delivery ? (delivery.get(row.id)?.impressions ?? 0).toLocaleString() : <Words today="—">Not Available</Words>}
            </span>
          ),
        },
        {
          key: 'clicks',
          head: 'Clicks',
          align: 'right',
          cell: (row) => (
            <span className={`${SOFT} tabular-nums`}>
              {delivery ? (delivery.get(row.id)?.clicks ?? 0).toLocaleString() : <Words today="—">Not Available</Words>}
            </span>
          ),
        },
      ]}
      action={
        cancelable
          ? {
              head: 'Actions',
              cell: (row) =>
                isCancelable(row.effective) && (
                  <CancelPlacementButton
                    id={row.id}
                    listingName={row.listings?.name ?? 'this placement'}
                  />
                ),
            }
          : undefined
      }
    />
  )
}

function statusClass(status: SponsoredEffectiveStatus) {
  switch (status) {
    case 'active':
      return 'bg-green-100 text-green-700'
    case 'scheduled':
      return 'bg-blue-100 text-blue-700'
    case 'expired':
    case 'canceled':
      return 'bg-charcoal/10 text-charcoal-soft'
    default:
      return 'bg-charcoal/10 text-charcoal-soft'
  }
}

function fmt(iso: string | null) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export default async function SponsoredPlacementsPage() {
  await requireAdmin()
  const supabase = await createClient()

  const { data: placements } = await supabase
    .from('sponsored_placements')
    .select(
      `
      id, position, status, starts_at, ends_at,
      listings!sponsored_placements_listing_id_fkey(id, name, slug),
      cities!sponsored_placements_city_id_fkey(name),
      categories!sponsored_placements_category_id_fkey(name)
    `
    )
    .order('starts_at', { ascending: false })
    .limit(100)

  const raw = (placements ?? []) as unknown as PlacementRow[]

  // Bucket on the DERIVED status, not the stored one. The stored value is
  // written once at creation and nothing ever moves it on, so a placement whose
  // ends_at passed months ago still says 'active' in the row. This table used to
  // report that verbatim while the delivery path had long since stopped serving
  // it. See lib/listings/sponsoredStatus.ts.
  const now = new Date()
  const rows: Row[] = raw.map((r) => ({ ...r, effective: effectiveSponsoredStatus(r, now) }))

  const active = rows.filter((r) => r.effective === 'active')
  const scheduled = rows.filter((r) => r.effective === 'scheduled')
  const ended = rows.filter(
    (r) => r.effective === 'expired' || r.effective === 'canceled' || r.effective === 'inactive'
  )

  // Delivery counts. `delivery === null` is the honest "we could not read this"
  // state and renders "—"; it is what the page shows until the migration that
  // creates sponsored_placement_delivery has been applied to this environment.
  let delivery: DeliveryMap = null
  if (rows.length > 0) {
    // Not yet in the generated Database types — cast through any, same as the
    // other post-generation RPCs in app/admin/analytics.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: counts, error: deliveryError } = await (supabase as any).rpc(
      'sponsored_placement_delivery',
      { p_placement_ids: rows.map((r) => r.id) }
    )
    if (deliveryError) {
      console.error('[admin/sponsored] delivery counts unavailable', deliveryError)
    } else {
      const map = new Map<string, Delivery>()
      for (const c of (counts ?? []) as Array<{
        placement_id: string
        impressions: number | string
        clicks: number | string
      }>) {
        map.set(c.placement_id, {
          impressions: Number(c.impressions),
          clicks: Number(c.clicks),
        })
      }
      delivery = map
    }
  }

  return (
    <div className="max-w-4xl space-y-8">
      <PageHeader
        title="Sponsored Placements"
        sub="Manage paid listing placements injected into discover results."
        plain={{ sub: 'font-body text-sm text-charcoal-soft mt-0.5' }}
        actions={
          <Link
            href="/admin/sponsored/new"
            className={`inline-flex items-center gap-2 h-10 px-5 rounded-full bg-brand-black text-white font-body font-bold text-sm hover:bg-charcoal transition-colors shrink-0 ${ADMIN_PRIMARY}`}
          >
            <Plus className="size-4" aria-hidden="true" />
            New Placement
          </Link>
        }
      />

      {rows.length > 0 && delivery === null && (
        <p
          className="font-body text-sm text-charcoal-soft rounded-lg border border-charcoal/10 bg-pale-lavender/30 px-4 py-3 look-new:rounded-2xl look-new:border-[#E7E6EB] look-new:bg-white look-new:p-4 look-new:text-base look-new:text-charcoal"
          role="status"
        >
          <Words
            today={
              <>
                Delivery counts are unavailable in this environment. They read through{' '}
                <code className="font-mono text-xs">sponsored_placement_delivery</code>, added in
                migration <code className="font-mono text-xs">20260815000000</code>. Until that
                migration is applied here, impressions and clicks show as &ldquo;&mdash;&rdquo;
                rather than zero.
              </>
            }
          >
            Times Shown and Clicks are not available right now. They are not zero.
          </Words>
        </p>
      )}

      <section aria-labelledby="active-heading">
        <h2 id="active-heading" className={`${SECTION} mb-3`}>
          Active
          <AdminCount n={active.length} />
        </h2>
        <PlacementTable name="Active" items={active} delivery={delivery} cancelable />
      </section>

      <section aria-labelledby="scheduled-heading">
        <h2 id="scheduled-heading" className={`${SECTION} mb-3`}>
          Scheduled
          <AdminCount n={scheduled.length} />
        </h2>
        <PlacementTable name="Scheduled" items={scheduled} delivery={delivery} cancelable />
      </section>

      <section aria-labelledby="ended-heading">
        <h2 id="ended-heading" className={`${SECTION} mb-3`}>
          Ended
          <AdminCount n={ended.length} />
        </h2>
        <PlacementTable name="Ended" items={ended} delivery={delivery} />
      </section>
    </div>
  )
}
