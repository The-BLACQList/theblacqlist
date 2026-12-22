import Link from 'next/link'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { requireAdmin } from '@/lib/admin/guard'
import { createServiceClient } from '@/lib/supabase/server'
import { updateArticleAction } from '@/lib/actions/editorial/articles'
import { ArticleAdminForm } from '@/components/editorial/AdminEditorialForm'
import { PANEL } from '@/components/admin/adminClasses'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { NEW_BOX, NEW_WORDS } from '@/components/admin/refresh/buttons'
import { Words } from '@/components/admin/refresh/form'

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
        plain={{ back: 'arrow' }}
      />

      <div className={`${PANEL} p-6`}>
        <ArticleAdminForm
          action={updateArticleAction}
          defaultValues={defaultValues}
          redirectOnSuccess="/admin/blacqlight"
        />
      </div>

      {article.status === 'published' && (
        <div
          className={`rounded-lg bg-amber-gold/10 border border-amber-gold/20 px-4 py-3 ${NEW_BOX}`}
        >
          <p className={`font-subhead text-sm text-brand-black ${NEW_WORDS}`}>
            <Words today="This article is live at">Live Page:</Words>{' '}
            <Link
              href={`/blacqlight/${article.slug}`}
              target="_blank"
              className="underline underline-offset-2 hover:text-amber look-new:inline-flex look-new:min-h-11 look-new:items-center look-new:break-all look-new:font-semibold look-new:text-amber look-new:underline-offset-4"
            >
              /blacqlight/{article.slug}
            </Link>
          </p>
        </div>
      )}
    </div>
  )
}
