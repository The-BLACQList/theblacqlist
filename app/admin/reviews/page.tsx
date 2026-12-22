import type { Metadata } from 'next'
import { requireAdmin } from '@/lib/admin/guard'
import { ReviewsNew } from '@/components/admin/refresh/ReviewsNew'

export const metadata: Metadata = { title: 'Reviews' }

interface PageProps {
  searchParams: Promise<{ status?: string; page?: string }>
}

export default async function AdminReviewsPage({ searchParams }: PageProps) {
  await requireAdmin()
  const { status = 'intake', page = '1' } = await searchParams

  const pageNum = Math.max(1, parseInt(page))
  return <ReviewsNew status={status} page={pageNum} />
}
