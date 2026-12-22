import type { Metadata } from 'next'

import { requireAdmin } from '@/lib/admin/guard'
import { createCollectionAction } from '@/lib/actions/editorial/collections'
import { CollectionAdminForm } from '@/components/editorial/AdminEditorialForm'
import { PANEL } from '@/components/admin/adminClasses'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'

export const metadata: Metadata = { title: 'New Collection' }

export default async function NewCollectionPage() {
  await requireAdmin()

  return (
    <div className="max-w-[640px] space-y-6">
      <PageHeader
        title="New Collection"
        sub="Create a curated list of listings for the public collections page."
        back={{ href: '/admin/collections', label: 'Collections' }}
        plain={{ back: 'arrow' }}
      />

      <div className={`${PANEL} p-6`}>
        <CollectionAdminForm
          action={createCollectionAction}
          redirectOnSuccess="/admin/collections"
        />
      </div>
    </div>
  )
}
