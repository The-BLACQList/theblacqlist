import Link from 'next/link'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { requireAdmin } from '@/lib/admin/guard'
import { createServiceClient } from '@/lib/supabase/server'
import { updateArticleAction } from '@/lib/actions/editorial/articles'
import { ArticleAdminForm } from '@/components/editorial/AdminEditorialForm'
import { PANEL } from '@/components/admin/adminClasses'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { KIT_BOX, KIT_WORDS } from '@/components/admin/refresh/buttons'

export const metadata: Metadata = { title: 'Edit Article' }

interface Props {
  params: Promise<{ id: string }>
}

export default async function EditArticlePage({ params }: Props) {
  await requireAdmin()
  const { id } = await params
  const serviceClient = createServiceClient()

  const { data: article } = await serviceClient
    .from('editorial_articles')
    .select('id, title, slug, subtitle, body, author_name, meta_description, tags, status')
    .eq('id', id)
    .single()

  if (!article) notFound()

  const defaultValues = {
    ...article,
    tags: article.tags ?? undefined,
    author_name: article.author_name ?? 'The BLACQList Team',
  }

  return (
    <div className="max-w-[720px] space-y-6">
      <PageHeader
        title="Edit Article"
        sub={article.title}
        back={{ href: '/admin/blacqlight', label: 'BLACQLight' }}
      />

      <div className={`${PANEL} p-6`}>
        <ArticleAdminForm
          action={updateArticleAction}
          defaultValues={defaultValues}
          redirectOnSuccess="/admin/blacqlight"
        />
      </div>

      {article.status === 'published' && (
        <div className={`${KIT_BOX}`}>
          <p className={`font-subhead ${KIT_WORDS}`}>
            Live Page:{' '}
            <Link
              href={`/blacqlight/${article.slug}`}
              target="_blank"
              className="underline hover:text-amber inline-flex min-h-11 items-center break-all font-semibold text-amber underline-offset-4"
            >
              /blacqlight/{article.slug}
            </Link>
          </p>
        </div>
      )}
    </div>
  )
}
