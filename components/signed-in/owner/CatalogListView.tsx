import Link from 'next/link'
import type { Route } from 'next'
import { ExternalLink, Plus } from 'lucide-react'

import { actionName } from '@/components/account/refresh/look'
import { HiddenContentNotice } from '@/components/dashboard/HiddenContentNotice'
import { DataTable, type Column } from '@/components/signed-in/kit/DataTable'
import { EmptyState } from '@/components/signed-in/kit/EmptyState'
import { Notice } from '@/components/signed-in/kit/Notice'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { StatusPill, statusWord } from '@/components/signed-in/kit/StatusPill'
import { Tag } from '@/components/signed-in/kit/Tag'
import { BTN_PRIMARY, BTN_SECONDARY, PAGE } from '@/components/signed-in/member/look'

export type CatalogKind = 'product' | 'service'

export interface CatalogRow {
  id: string
  name: string
  slug: string | null
  status: string
  /** The page it is sold by. */
  listingName: string
  /** Ready to show, e.g. "$38" or "Starting at $40"; null when there is none. */
  price: string | null
  /** Services only: how it is delivered, in words. */
  delivery?: string | null
  /** Active, but on a page below Growth, so hidden from the public (ticket 105). */
  hidden: boolean
}

const NOUN: Record<CatalogKind, { one: string; many: string; base: string; publicBase: string }> = {
  product: { one: 'Product', many: 'Products', base: '/dashboard/products', publicBase: '/marketplace/products' },
  service: { one: 'Service', many: 'Services', base: '/dashboard/services', publicBase: '/marketplace/services' },
}

/**
 * Ticket 425 (Signed-In Refresh): /dashboard/products and /dashboard/services
 * on the List template. Drawn only while FEATURE_SIGNED_IN_REFRESH is on.
 *
 * DataTable from 768px, its phone cards below it, every column kept. The
 * stored status is a StatusPill in Title Case, never the raw value (rule 35);
 * "Hidden on Your Page" is a fact, so a Tag (rule 36). View and Edit carry
 * the item's name (rule 19). Add is the page's one Primary, not gold
 * (rules 7 and 11).
 */
export function CatalogListView({
  kind,
  rows,
  created,
  hiddenCount,
  hiddenFootnote,
  offerGrowth,
}: {
  kind: CatalogKind
  rows: CatalogRow[]
  /** The ?created= value after a save: "active" or "draft". */
  created?: string
  hiddenCount: number
  hiddenFootnote: string
  offerGrowth: boolean
}) {
  const n = NOUN[kind]
  const addHref = `${n.base}/new`

  const columns: Column<CatalogRow>[] = [
    {
      key: 'name',
      head: n.one,
      rowHeader: true,
      cell: (r) => (
        <span className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="min-w-0 break-words">{r.name}</span>
          {r.hidden && <Tag>Hidden on Your Page</Tag>}
        </span>
      ),
    },
    { key: 'page', head: 'Sold By', cell: (r) => <span className="break-words">{r.listingName}</span> },
    ...(kind === 'service'
      ? [{ key: 'delivery', head: 'Delivery', cell: (r: CatalogRow) => r.delivery ?? 'Not Set' }]
      : []),
    { key: 'price', head: 'Price', cell: (r) => <span className="tabular-nums">{r.price ?? 'Not Set'}</span> },
    { key: 'status', head: 'Status', cell: (r) => <StatusPill status={r.status} label={statusWord(r.status)} /> },
  ]

  return (
    <div className={PAGE} data-testid={`${kind}s-view`}>
      {(created === 'active' || created === 'draft') && (
        <div role="status">
          <Notice title={created === 'active' ? `${n.one} Published` : `${n.one} Saved as a Draft`}>
            {created === 'active'
              ? 'It is live on your storefront and in the marketplace now.'
              : `It is not public yet. Open it below and set Status to Active to publish it.`}
          </Notice>
        </div>
      )}
      <HiddenContentNotice
        counts={hiddenCount > 0 ? [{ kind: kind === 'product' ? 'products' : 'services', hidden: hiddenCount, limit: 0 }] : []}
        footnote={hiddenFootnote}
        offerGrowth={offerGrowth}
      />

      <PageHeader
        eyebrow="My Business"
        title={n.many}
        sub={`Manage your marketplace ${n.many.toLowerCase()}.`}
        actions={
          rows.length > 0 ? (
            <Link href={addHref as Route} className={BTN_PRIMARY}>
              <Plus className="size-4 shrink-0" aria-hidden="true" />
              Add {n.one}
            </Link>
          ) : undefined
        }
      />

      {rows.length === 0 ? (
        <EmptyState
          title={`No ${n.many} Yet`}
          body={`Add your first ${n.one.toLowerCase()} to start selling in the marketplace.`}
          actions={
            <Link href={addHref as Route} className={BTN_PRIMARY}>
              <Plus className="size-4 shrink-0" aria-hidden="true" />
              Add Your First {n.one}
            </Link>
          }
        />
      ) : (
        <DataTable
          caption={`Your ${n.many}`}
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          action={{
            head: 'Actions',
            cell: (r) => (
              <span className="inline-flex flex-wrap items-center justify-end gap-2 xl:flex-nowrap">
                {r.status === 'active' && !r.hidden && r.slug && (
                  <Link
                    href={`${n.publicBase}/${r.slug}` as Route}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${actionName('View', r.name)}, opens in a new tab`}
                    className={BTN_SECONDARY}
                  >
                    View
                    <ExternalLink className="size-4 shrink-0" aria-hidden="true" />
                  </Link>
                )}
                <Link href={`${n.base}/${r.id}/edit` as Route} aria-label={actionName('Edit', r.name)} className={BTN_SECONDARY}>
                  Edit
                </Link>
              </span>
            ),
          }}
        />
      )}
    </div>
  )
}
