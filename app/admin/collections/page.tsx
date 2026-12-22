import Link from 'next/link'
import type { Metadata } from 'next'
import { Plus } from 'lucide-react'

import { requireAdmin } from '@/lib/admin/guard'
import { createServiceClient } from '@/lib/supabase/server'
import { AdminEmpty, AdminTable } from '@/components/admin/AdminKit'
import { ADMIN_PRIMARY, CELL, CHIP } from '@/components/admin/adminClasses'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { StatusPill } from '@/components/signed-in/kit/StatusPill'

export const metadata: Metadata = { title: 'Collections' }

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export default async function AdminCollectionsPage() {
  await requireAdmin()
  const serviceClient = createServiceClient()

  const { data: collections } = await serviceClient
    .from('collections')
    .select('id, title, slug, is_active, display_order, created_at')
    .order('display_order', { ascending: true })

  const { data: counts } = await serviceClient.from('collection_items').select('collection_id')

  const countMap: Record<string, number> = {}
  for (const row of counts ?? []) {
    countMap[row.collection_id] = (countMap[row.collection_id] ?? 0) + 1
  }

  const items = collections ?? []

  return (
    <div className="space-y-6">
      <PageHeader
        title="Collections"
        sub="Manage curated listing collections visible on the public site."
        actions={
          <Link
            href="/admin/collections/new"
            className={`inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-amber-gold hover:bg-light-gold text-brand-black font-subhead font-bold text-sm transition-colors shrink-0 ${ADMIN_PRIMARY}`}
          >
            <Plus className="size-3.5" aria-hidden="true" />
            New Collection
          </Link>
        }
      />

      {items.length === 0 ? (
        <AdminEmpty
          title="No Collections Yet"
          plainTitle="No Collections Yet"
          plainBody="font-body text-sm text-charcoal-soft mb-4"
          plain="Create your first collection to curate listings for the public site."
          body="Create your first collection to curate listings for the public site."
          actions={
            <Link
              href="/admin/collections/new"
              className={`inline-flex items-center gap-1.5 h-9 px-5 rounded-full bg-amber-gold hover:bg-light-gold text-brand-black font-subhead font-bold text-sm transition-colors ${ADMIN_PRIMARY}`}
            >
              <Plus className="size-3.5" aria-hidden="true" />
              New Collection
            </Link>
          }
        />
      ) : (
        <AdminTable
          caption={'All Collections'}
          rows={items}
          rowKey={(c) => c.id}
          columns={[
            {
              key: 'title',
              head: 'Title',
              rowHeader: true,
              cell: (c) => <p className={CELL.name}>{c.title}</p>,
            },
            {
              key: 'slug',
              head: 'Slug',
              hideBelow: 'md',
              cell: (c) => <span className={CELL.text}>{c.slug}</span>,
            },
            {
              key: 'listings',
              head: 'Listings',
              hideBelow: 'lg',
              cell: (c) => <span className={CELL.text}>{countMap[c.id] ?? 0}</span>,
            },
            {
              key: 'status',
              head: 'Status',
              cell: (c) => (
                <StatusPill
                  status={c.is_active ? 'active' : 'inactive'}
                  plain={CHIP(c.is_active)}
                />
              ),
            },
            {
              key: 'created',
              head: 'Created',
              hideBelow: 'md',
              cell: (c) => <span className={CELL.text}>{formatDate(c.created_at)}</span>,
            },
          ]}
          action={{
            head: 'Edit',
            cell: (c) => (
              <Link href={`/admin/collections/${c.id}/edit`} className={CELL.link}>
                Edit<span className="sr-only hidden look-new:inline"> {c.title}</span>
                <span className="look-new:hidden"> →</span>
              </Link>
            ),
          }}
        />
      )}
    </div>
  )
}
