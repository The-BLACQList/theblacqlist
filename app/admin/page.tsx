import type { Metadata } from 'next'

import { requireAdmin } from '@/lib/admin/guard'
import { getPendingCounts } from '@/lib/admin/pendingCounts'
import { getRecentDecisions } from '@/lib/admin/recentDecisions'
import { OverviewNew } from '@/components/admin/refresh/OverviewNew'

export const metadata: Metadata = { title: 'Overview' }

export default async function AdminOverviewPage() {
  const { user } = await requireAdmin()

  const [counts, decisions] = await Promise.all([
    getPendingCounts(),
    getRecentDecisions(user.id),
  ])
  return <OverviewNew counts={counts} decisions={decisions} />
}
