import type { Metadata } from 'next'
import { requireAdmin } from '@/lib/admin/guard'
import { createServiceClient } from '@/lib/supabase/server'
import { ClaimDetailNew } from '@/components/admin/refresh/ClaimDetailNew'

// Ticket 428: a decision email waits 30 seconds for an Undo, after the answer.
export const maxDuration = 60

interface PageProps {
  params: Promise<{ id: string }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params
  const serviceClient = createServiceClient()
  const { data } = await serviceClient
    .from('claims')
    .select('listings!claims_listing_id_fkey(name)')
    .eq('id', id)
    .maybeSingle()
  const listing = data?.listings as { name: string } | null
  return { title: listing?.name ? `Claim — ${listing.name}` : 'Claim Detail' }
}

export default async function AdminClaimDetailPage({ params }: PageProps) {
  await requireAdmin()
  const { id } = await params
  return <ClaimDetailNew id={id} />
}
