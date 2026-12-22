import type { Metadata } from 'next'

import { NEW_BOX, NEW_WORDS } from '@/components/admin/refresh/buttons'
import { AdminCount, AdminEmpty, AdminTable } from '@/components/admin/AdminKit'
import { FACTS, Fact } from '@/components/admin/marketplace/Fact'
import {
  MK_CARD,
  MK_CARD_TITLE,
  MK_META,
  MK_NONE,
  MK_SECTION,
  MK_TABLE,
} from '@/components/admin/marketplace/look'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { StatusPill } from '@/components/signed-in/kit/StatusPill'
import { AdminAddStockist, type ProductOption } from '@/components/admin/stockists/AdminAddStockist'
import { StockistDecision } from '@/components/admin/stockists/StockistDecision'
import { requireAdmin } from '@/lib/admin/guard'
import { isFeatureEnabled } from '@/lib/env'
import { STOCKIST_STATUS_LABEL, storeLine, type StockistStore } from '@/lib/marketplace/stockists'
import { createServiceClient } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Stockists' }

const H2 = `font-subhead text-sm font-semibold uppercase tracking-wide text-charcoal-soft ${MK_SECTION}`
const SOFT = 'font-body text-charcoal-soft look-new:font-subhead look-new:text-charcoal'
const WARN = `rounded-lg bg-amber-gold/10 px-3 py-2 font-body text-xs text-charcoal ${NEW_BOX} ${NEW_WORDS}`

// Ticket 213: stores that carry a product, waiting for the founder. Rows a
// shopper reported as missing come first (they are showing right now), then
// new rows. Approve sets the shown date to the day the brand reported it.

type Rel<T> = T | T[] | null
const one = <T,>(v: Rel<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v)

type Row = {
  id: string
  status: 'pending' | 'approved' | 'declined'
  source: 'owner' | 'admin'
  submitted_by: string | null
  brand_updated_at: string | null
  reported_missing_at: string | null
  reviewed_at: string | null
  created_at: string
  stores: Rel<StockistStore>
  marketplace_products: Rel<{ name: string; listings: Rel<{ name: string }> }>
  directory_products: Rel<{ name: string; directory_brands: Rel<{ name: string }> }>
}

const SELECT =
  'id, status, source, submitted_by, brand_updated_at, reported_missing_at, reviewed_at, created_at, ' +
  'stores(id, name, banner, kind, url, address, city, state, zip, status), ' +
  'marketplace_products(name, listings(name)), ' +
  'directory_products(name, directory_brands(name))'

const when = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'America/New_York',
  })

function productLabel(r: Row): { product: string; by: string; kind: string } {
  const mp = one(r.marketplace_products)
  if (mp) return { product: mp.name, by: one(mp.listings)?.name ?? 'Seller', kind: 'Shop Product' }
  const dp = one(r.directory_products)
  return { product: dp?.name ?? 'Product', by: one(dp?.directory_brands ?? null)?.name ?? 'Brand', kind: 'Directory' }
}

export default async function StockistsPage() {
  await requireAdmin()
  const on = isFeatureEnabled('signedInRefresh')
  const db = createServiceClient()
  const [{ data: reported }, { data: pending }, { data: recent }, { data: dps }, { data: mps }] =
    await Promise.all([
      db
        .from('stockists')
        .select(SELECT)
        .eq('status', 'approved')
        .not('reported_missing_at', 'is', null)
        .order('reported_missing_at'),
      db.from('stockists').select(SELECT).eq('status', 'pending').order('created_at'),
      db
        .from('stockists')
        .select(SELECT)
        .neq('status', 'pending')
        .not('reviewed_at', 'is', null)
        .order('reviewed_at', { ascending: false })
        .limit(25),
      db
        .from('directory_products')
        .select('id, name, directory_brands(name)')
        .order('name')
        .limit(1000),
      db
        .from('marketplace_products')
        .select('id, name, listings(name)')
        .eq('product_kind', 'physical')
        .order('name')
        .limit(1000),
    ])

  const queue = [
    ...((reported ?? []) as unknown as Row[]),
    ...((pending ?? []) as unknown as Row[]),
  ]
  const done = (recent ?? []) as unknown as Row[]

  // Who sent each row in the queue.
  const ids = [...new Set(queue.map((r) => r.submitted_by).filter((v): v is string => !!v))]
  const { data: people } = ids.length
    ? await db.from('profiles').select('id, display_name').in('id', ids)
    : { data: [] as { id: string; display_name: string | null }[] }
  const nameOf = new Map((people ?? []).map((p) => [p.id, p.display_name]))

  type DpOpt = { id: string; name: string; directory_brands: Rel<{ name: string }> }
  type MpOpt = { id: string; name: string; listings: Rel<{ name: string }> }
  const options: ProductOption[] = [
    ...((dps ?? []) as unknown as DpOpt[]).map((p) => ({
      value: `directory:${p.id}`,
      label: `${one(p.directory_brands)?.name ?? 'Brand'}: ${p.name}${on ? ' · Directory' : ' (Directory)'}`,
    })),
    ...((mps ?? []) as unknown as MpOpt[]).map((p) => ({
      value: `marketplace:${p.id}`,
      label: `${one(p.listings)?.name ?? 'Seller'}: ${p.name}${on ? ' · Shop' : ' (Shop)'}`,
    })),
  ].sort((a, b) => a.label.localeCompare(b.label))

  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader
        title="Stockists"
        sub="Stores that carry a product. Nothing shows to shoppers until you approve it. Check the store carries the product before you approve."
        back={{ href: '/admin/marketplace', label: 'Marketplace' }}
        plain={{ back: 'arrow' }}
      />

      <section className="space-y-3">
        <h2 className={H2}>
          Waiting{on && queue.length === 0 ? null : <AdminCount n={queue.length} />}
        </h2>
        {queue.length === 0 ? (
          <AdminEmpty
            heading="h3"
            compact
            title="No Stores Waiting"
            body="A store comes here when an owner adds one or a shopper says it’s not there."
            plain="No stores waiting."
            {...MK_NONE}
          />
        ) : (
          <ul className="space-y-3">
            {queue.map((r) => {
              const store = one(r.stores)
              const name = store ? storeLine(store) : 'Store'
              const p = productLabel(r)
              const isReported = r.status === 'approved' && !!r.reported_missing_at
              return (
                <li
                  key={r.id}
                  data-stockist-id={r.id}
                  className={`rounded-xl border border-charcoal/10 bg-white p-5 space-y-3 look-new:space-y-4 ${MK_CARD}`}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3
                      className={`font-subhead text-base font-semibold tracking-normal leading-normal text-brand-black ${MK_CARD_TITLE}`}
                    >
                      {name}
                    </h3>
                    <span className={`font-body text-xs text-charcoal-soft ${MK_META}`}>
                      Sent {when(r.created_at)}
                    </span>
                  </div>
                  {isReported && (
                    <p className={WARN}>
                      {on
                        ? `A shopper said it’s not there on ${when(r.reported_missing_at!)}. It still shows, in amber, until the brand chooses Still There or you take it down.`
                        : `A shopper said it’s not there (${when(r.reported_missing_at!)}). It still shows, in amber, until the brand taps Still There or you take it down.`}
                    </p>
                  )}
                  {store?.status === 'closed' && (
                    <p className={WARN}>This store is marked closed.</p>
                  )}
                  <dl className={FACTS}>
                    <Fact label="Product">
                      {on ? `${p.product} · ${p.kind}` : `${p.product} (${p.kind})`}
                    </Fact>
                    <Fact label="Brand or Seller">{p.by}</Fact>
                    <Fact label="Added By">
                      {r.source === 'admin' ? 'Admin' : 'Owner'}
                      {r.submitted_by
                        ? `, ${nameOf.get(r.submitted_by) || 'No name on profile'}`
                        : ''}
                    </Fact>
                    {r.brand_updated_at && (
                      <Fact label="Brand Update">{when(r.brand_updated_at)}</Fact>
                    )}
                  </dl>
                  <StockistDecision
                    stockistId={r.id}
                    canApprove={r.status === 'pending'}
                    item={`${name}, ${p.product}`}
                  />
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <h2 className={H2}>Add a Store</h2>
        <AdminAddStockist products={options} />
      </section>

      {done.length > 0 && (
        <section className="space-y-3">
          <h2 className={H2}>Answered</h2>
          <AdminTable
            caption="Answered Stores"
            showCaption={false}
            rows={done}
            rowKey={(r) => r.id}
            plain={MK_TABLE}
            columns={[
              {
                key: 'store',
                head: 'Store',
                rowHeader: true,
                cell: (r) => {
                  const store = one(r.stores)
                  return (
                    <span className="font-body text-charcoal look-new:font-subhead look-new:text-ink">
                      {store ? storeLine(store) : 'Store'}
                    </span>
                  )
                },
              },
              {
                key: 'product',
                head: 'Product',
                cell: (r) => {
                  const p = productLabel(r)
                  return (
                    <span className={SOFT}>
                      {p.by}: {p.product}
                    </span>
                  )
                },
              },
              {
                key: 'answer',
                head: 'Answer',
                cell: (r) => (
                  <StatusPill
                    status={r.status}
                    label={STOCKIST_STATUS_LABEL[r.status]}
                    plain="font-body text-charcoal"
                  />
                ),
              },
              {
                key: 'when',
                head: 'When',
                cell: (r) => (
                  <span className={SOFT}>{r.reviewed_at ? when(r.reviewed_at) : ''}</span>
                ),
              },
            ]}
          />
        </section>
      )}
    </div>
  )
}
