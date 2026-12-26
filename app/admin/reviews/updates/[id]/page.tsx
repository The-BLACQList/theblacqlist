import type { Metadata } from 'next'

import { ReviewUpdateDetail } from '@/components/admin/refresh/ReviewUpdateDetail'
import { requireAdmin } from '@/lib/admin/guard'

export const metadata: Metadata = { title: 'Update to a Review' }
// The email to the owner waits 30 seconds for an Undo, after the answer.
export const maxDuration = 60

interface PageProps {
  params: Promise<{ id: string }>
}

/** Ticket 478: one update to a review. */
export default async function AdminReviewUpdatePage({ params }: PageProps) {
  await requireAdmin()
  const { id } = await params
  return <ReviewUpdateDetail id={id} />
}
