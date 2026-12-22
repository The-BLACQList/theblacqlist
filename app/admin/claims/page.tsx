import type { Metadata } from 'next'
import { requireAdmin } from '@/lib/admin/guard'
import { ClaimsNew } from '@/components/admin/refresh/ClaimsNew'

export const metadata: Metadata = { title: 'Claims' }

interface PageProps {
  searchParams: Promise<{ status?: string; page?: string }>
}

export default async function AdminClaimsPage({ searchParams }: PageProps) {
  await requireAdmin()
  const { status = 'pending', page = '1' } = await searchParams

  const pageNum = Math.max(1, parseInt(page))
  return <ClaimsNew status={status} page={pageNum} />
}
