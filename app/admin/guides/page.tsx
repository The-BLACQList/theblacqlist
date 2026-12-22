import Link from 'next/link'
import type { Metadata } from 'next'
import { Plus } from 'lucide-react'

import { requireAdmin } from '@/lib/admin/guard'
import { createServiceClient } from '@/lib/supabase/server'
import { AdminEmpty, AdminTable } from '@/components/admin/AdminKit'
import { ADMIN_PRIMARY, CELL, CHIP } from '@/components/admin/adminClasses'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { StatusPill } from '@/components/signed-in/kit/StatusPill'
import { Words } from '@/components/admin/refresh/form'

export const metadata: Metadata = { title: 'Guides' }

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export default async function AdminGuidesPage() {
  await requireAdmin()
  const serviceClient = createServiceClient()

  const { data: guides } = await serviceClient
    .from('guides')
    .select('id, title, slug, city, status, published_at, created_at')
    .order('created_at', { ascending: false })

  const items = guides ?? []

  return (
    <div className="space-y-6">
      <PageHeader
        title="Guides"
        sub="Manage city guides and their sections."
        actions={
          <Link
            href="/admin/guides/new"
            className={`inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-amber-gold hover:bg-light-gold text-brand-black font-subhead font-bold text-sm transition-colors shrink-0 ${ADMIN_PRIMARY}`}
          >
            <Plus className="size-3.5" aria-hidden="true" />
            New Guide
          </Link>
        }
      />

      {items.length === 0 ? (
        <AdminEmpty
          title="No Guides Yet"
          plainTitle="No Guides Yet"
          plainBody="font-body text-sm text-charcoal-soft mb-4"
          plain="Create your first city guide."
          body="Create your first city guide."
          actions={
            <Link
              href="/admin/guides/new"
              className={`inline-flex items-center gap-1.5 h-9 px-5 rounded-full bg-amber-gold hover:bg-light-gold text-brand-black font-subhead font-bold text-sm transition-colors ${ADMIN_PRIMARY}`}
            >
              <Plus className="size-3.5" aria-hidden="true" />
              New Guide
            </Link>
          }
        />
      ) : (
        <AdminTable
          caption={'All Guides'}
          rows={items}
          rowKey={(g) => g.id}
          columns={[
            {
              key: 'title',
              head: 'Title',
              rowHeader: true,
              cell: (g) => (
                <>
                  <p className={CELL.name}>{g.title}</p>
                  <p
                    className={`font-body text-xs text-charcoal-faint mt-0.5 look-new:text-sm look-new:text-charcoal`}
                  >
                    {g.slug}
                  </p>
                </>
              ),
            },
            {
              key: 'city',
              head: 'City',
              hideBelow: 'md',
              cell: (g) => (
                <span className={CELL.text}>{g.city ?? <Words today="—">Not Set</Words>}</span>
              ),
            },
            {
              key: 'status',
              head: 'Status',
              cell: (g) => (
                <StatusPill
                  status={g.status === 'published' ? 'published' : 'draft'}
                  plain={CHIP(g.status === 'published')}
                />
              ),
            },
            {
              key: 'published',
              head: 'Published',
              hideBelow: 'md',
              cell: (g) => (
                <span className={CELL.text}>
                  {g.published_at ? (
                    formatDate(g.published_at)
                  ) : (
                    <Words today="—">Not Published</Words>
                  )}
                </span>
              ),
            },
          ]}
          action={{
            head: 'Edit',
            cell: (g) => (
              <Link href={`/admin/guides/${g.id}/edit`} className={CELL.link}>
                Edit<span className="sr-only hidden look-new:inline"> {g.title}</span>
                <span className="look-new:hidden"> →</span>
              </Link>
            ),
          }}
        />
      )}
    </div>
  )
}
