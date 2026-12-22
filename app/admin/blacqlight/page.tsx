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

export const metadata: Metadata = { title: 'BLACQLight Articles' }

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export default async function AdminBlacqlightPage() {
  await requireAdmin()
  const serviceClient = createServiceClient()

  const { data: articles } = await serviceClient
    .from('editorial_articles')
    .select('id, title, slug, author_name, status, published_at, created_at, tags')
    .order('created_at', { ascending: false })

  const items = articles ?? []

  return (
    <div className="space-y-6">
      <PageHeader
        title="BLACQLight"
        sub="Manage editorial articles and spotlight stories."
        actions={
          <Link
            href="/admin/blacqlight/new"
            className={`inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-amber-gold hover:bg-light-gold text-brand-black font-subhead font-bold text-sm transition-colors shrink-0 ${ADMIN_PRIMARY}`}
          >
            <Plus className="size-3.5" aria-hidden="true" />
            New Article
          </Link>
        }
      />

      {items.length === 0 ? (
        <AdminEmpty
          title="No Articles Yet"
          plainTitle="No Articles Yet"
          plainBody="font-body text-sm text-charcoal-soft mb-4"
          plain="Write your first BLACQLight story."
          body="Write your first BLACQLight story."
          actions={
            <Link
              href="/admin/blacqlight/new"
              className={`inline-flex items-center gap-1.5 h-9 px-5 rounded-full bg-amber-gold hover:bg-light-gold text-brand-black font-subhead font-bold text-sm transition-colors ${ADMIN_PRIMARY}`}
            >
              <Plus className="size-3.5" aria-hidden="true" />
              New Article
            </Link>
          }
        />
      ) : (
        <AdminTable
          caption={'All Articles'}
          rows={items}
          rowKey={(a) => a.id}
          columns={[
            {
              key: 'title',
              head: 'Title',
              rowHeader: true,
              cell: (a) => (
                <>
                  <p className={CELL.name}>{a.title}</p>
                  <p
                    className={`font-body text-xs text-charcoal-faint mt-0.5 look-new:text-sm look-new:text-charcoal`}
                  >
                    {a.slug}
                  </p>
                </>
              ),
            },
            {
              key: 'author',
              head: 'Author',
              hideBelow: 'lg',
              cell: (a) => (
                <span className={CELL.text}>
                  {a.author_name ?? <Words today="—">Not Set</Words>}
                </span>
              ),
            },
            {
              key: 'status',
              head: 'Status',
              cell: (a) => (
                <StatusPill
                  status={a.status === 'published' ? 'published' : 'draft'}
                  plain={CHIP(a.status === 'published')}
                />
              ),
            },
            {
              key: 'published',
              head: 'Published',
              hideBelow: 'md',
              cell: (a) => (
                <span className={CELL.text}>
                  {a.published_at ? (
                    formatDate(a.published_at)
                  ) : (
                    <Words today="—">Not Published</Words>
                  )}
                </span>
              ),
            },
          ]}
          action={{
            head: 'Edit',
            cell: (a) => (
              <Link href={`/admin/blacqlight/${a.id}/edit`} className={CELL.link}>
                Edit<span className="sr-only hidden look-new:inline"> {a.title}</span>
                <span className="look-new:hidden"> →</span>
              </Link>
            ),
          }}
        />
      )}
    </div>
  )
}
