import type { Metadata } from 'next'

import { AdminAddStockist, type ProductOption } from '@/components/admin/stockists/AdminAddStockist'
import { StockistDecision } from '@/components/admin/stockists/StockistDecision'
import { requireAdmin } from '@/lib/admin/guard'
import { STOCKIST_STATUS_LABEL, storeLine, type StockistStore } from '@/lib/marketplace/stockists'
import { createServiceClient } from '@/lib/supabase/server'

import { BackLink } from '../directory/_back'

export const metadata: Metadata = { title: 'Stockists' }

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
  const db = createServiceClient()
  const [{ data: reported }, { data: pending }, { data: recent }, { data: dps }, { data: mps }] = await Promise.all([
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
    db.from('directory_products').select('id, name, directory_brands(name)').order('name').limit(1000),
    db
      .from('marketplace_products')
      .select('id, name, listings(name)')
      .eq('product_kind', 'physical')
      .order('name')
      .limit(1000),
  ])

  const queue = [...((reported ?? []) as unknown as Row[]), ...((pending ?? []) as unknown as Row[])]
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
      label: `${one(p.directory_brands)?.name ?? 'Brand'}: ${p.name} (Directory)`,
    })),
    ...((mps ?? []) as unknown as MpOpt[]).map((p) => ({
      value: `marketplace:${p.id}`,
      label: `${one(p.listings)?.name ?? 'Seller'}: ${p.name} (Shop)`,
    })),
  ].sort((a, b) => a.label.localeCompare(b.label))

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <BackLink href="/admin/marketplace" label="Marketplace" />
        <h1 className="font-headline text-2xl text-brand-black">Stockists</h1>
        <p className="font-subhead text-sm text-charcoal-soft mt-0.5">
          Stores that carry a product. Nothing shows to shoppers until you approve it. Check the store carries the
          product before you approve.
        </p>
      </div>

      <section className="space-y-3">
        <h2 className="font-subhead text-sm font-semibold uppercase tracking-wide text-charcoal-soft">
          Waiting ({queue.length})
        </h2>
        {queue.length === 0 ? (
          <p className="rounded-xl border border-charcoal/10 bg-white px-5 py-8 text-center font-body text-sm text-charcoal-soft">
            No stores waiting.
          </p>
        ) : (
          <ul className="space-y-3">
            {queue.map((r) => {
              const store = one(r.stores)
              const p = productLabel(r)
              const isReported = r.status === 'approved' && !!r.reported_missing_at
              return (
                <li
                  key={r.id}
                  data-stockist-id={r.id}
                  className="rounded-xl border border-charcoal/10 bg-white p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-subhead text-base font-semibold text-brand-black">
                      {store ? storeLine(store) : 'Store'}
                    </p>
                    <span className="font-body text-xs text-charcoal-soft">Sent {when(r.created_at)}</span>
                  </div>
                  {isReported && (
                    <p className="rounded-lg bg-amber-gold/10 px-3 py-2 font-body text-xs text-charcoal">
                      A shopper said it’s not there ({when(r.reported_missing_at!)}). It still shows, in amber, until
                      the brand taps Still There or you take it down.
                    </p>
                  )}
                  {store?.status === 'closed' && (
                    <p className="rounded-lg bg-amber-gold/10 px-3 py-2 font-body text-xs text-charcoal">
                      This store is marked closed.
                    </p>
                  )}
                  <dl className="grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2 font-body text-sm">
                    <div>
                      <dt className="inline text-charcoal-soft">Product: </dt>
                      <dd className="inline text-charcoal">
                        {p.product} ({p.kind})
                      </dd>
                    </div>
                    <div>
                      <dt className="inline text-charcoal-soft">Brand or Seller: </dt>
                      <dd className="inline text-charcoal">{p.by}</dd>
                    </div>
                    <div>
                      <dt className="inline text-charcoal-soft">Added By: </dt>
                      <dd className="inline text-charcoal">
                        {r.source === 'admin' ? 'Admin' : 'Owner'}
                        {r.submitted_by ? `, ${nameOf.get(r.submitted_by) || 'No name on profile'}` : ''}
                      </dd>
                    </div>
                    {r.brand_updated_at && (
                      <div>
                        <dt className="inline text-charcoal-soft">Brand Update: </dt>
                        <dd className="inline text-charcoal">{when(r.brand_updated_at)}</dd>
                      </div>
                    )}
                  </dl>
                  <StockistDecision stockistId={r.id} canApprove={r.status === 'pending'} />
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="font-subhead text-sm font-semibold uppercase tracking-wide text-charcoal-soft">Add a Store</h2>
        <AdminAddStockist products={options} />
      </section>

      {done.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-subhead text-sm font-semibold uppercase tracking-wide text-charcoal-soft">Answered</h2>
          <div className="rounded-xl border border-charcoal/10 bg-white overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-charcoal/10 bg-[#f5f5f7]">
                  {['Store', 'Product', 'Answer', 'When'].map((h) => (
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
                {done.map((r) => {
                  const store = one(r.stores)
                  const p = productLabel(r)
                  return (
                    <tr key={r.id}>
                      <td className="px-5 py-3 font-body text-charcoal">{store ? storeLine(store) : 'Store'}</td>
                      <td className="px-5 py-3 font-body text-charcoal-soft">
                        {p.by}: {p.product}
                      </td>
                      <td className="px-5 py-3 font-body text-charcoal">{STOCKIST_STATUS_LABEL[r.status] ?? r.status}</td>
                      <td className="px-5 py-3 font-body text-charcoal-soft">{r.reviewed_at ? when(r.reviewed_at) : ''}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}
