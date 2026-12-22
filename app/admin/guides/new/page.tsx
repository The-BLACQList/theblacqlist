import type { Metadata } from 'next'

import { requireAdmin } from '@/lib/admin/guard'
import { createGuideAction } from '@/lib/actions/editorial/guides'
import { GuideAdminForm } from '@/components/editorial/AdminEditorialForm'
import { PANEL } from '@/components/admin/adminClasses'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'

export const metadata: Metadata = { title: 'New Guide' }

export default async function NewGuidePage() {
  await requireAdmin()

  return (
    <div className="max-w-[640px] space-y-6">
      <PageHeader
        title="New Guide"
        sub="Create a new city guide. Add sections after saving."
        back={{ href: '/admin/guides', label: 'Guides' }}
        plain={{ back: 'arrow' }}
      />

      <div className={`${PANEL} p-6`}>
        <GuideAdminForm action={createGuideAction} redirectOnSuccess="/admin/guides" />
      </div>
    </div>
  )
}
