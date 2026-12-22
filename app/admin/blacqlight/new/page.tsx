import type { Metadata } from 'next'

import { requireAdmin } from '@/lib/admin/guard'
import { createArticleAction } from '@/lib/actions/editorial/articles'
import { ArticleAdminForm } from '@/components/editorial/AdminEditorialForm'
import { PANEL } from '@/components/admin/adminClasses'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'

export const metadata: Metadata = { title: 'New Article' }

export default async function NewArticlePage() {
  await requireAdmin()

  return (
    <div className="max-w-[720px] space-y-6">
      <PageHeader
        title="New Article"
        sub="Write a new BLACQLight story or spotlight piece."
        back={{ href: '/admin/blacqlight', label: 'BLACQLight' }}
        plain={{ back: 'arrow' }}
      />

      <div className={`${PANEL} p-6`}>
        <ArticleAdminForm action={createArticleAction} redirectOnSuccess="/admin/blacqlight" />
      </div>
    </div>
  )
}
