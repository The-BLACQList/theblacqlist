import { notFound, redirect } from 'next/navigation'
import type { Metadata } from 'next'

import { AddUpdateForm } from '@/components/signed-in/member/AddUpdateForm'
import { Stars } from '@/components/signed-in/member/Stars'
import { PAGE, longDate } from '@/components/signed-in/member/look'
import { Card } from '@/components/signed-in/kit/Card'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { canWriteUpdate } from '@/lib/reviews/updateRules'
import { updatesForReviews } from '@/lib/reviews/updates'
import { createClient } from '@/lib/supabase/server'
import { getRequestUser } from '@/lib/supabase/requestUser'

export const metadata: Metadata = { title: 'Add an Update' }

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

/** Ticket 478: the member writes the one update their live review can have. */
export default async function AddUpdatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!UUID.test(id)) notFound()
  const [supabase, user] = await Promise.all([createClient(), getRequestUser()])
  if (!user) redirect(`/sign-in?next=/account/reviews/${id}/update`)

  const { data: review } = await supabase
    .from('reviews')
    .select('id, rating, title, body, status, created_at, listings(name, owner_user_id)')
    .eq('id', id)
    .eq('reviewer_user_id', user.id)
    .maybeSingle()
  if (!review) notFound()

  const listing = review.listings as { name: string; owner_user_id: string | null } | null
  const updates = await updatesForReviews([review.id])
  const update = updates?.get(review.id) ?? null
  // Already sent, not live, or their own page now: My Reviews says where it stands.
  if (!updates || !listing || listing.owner_user_id === user.id || !canWriteUpdate(review.status, update)) {
    redirect('/account/reviews')
  }

  const words = review.body?.trim() || review.title?.trim() || ''
  return (
    <div className={`${PAGE} max-w-[720px]`} data-testid="add-update">
      <PageHeader
        back={{ href: '/account/reviews', label: 'Back to My Reviews' }}
        eyebrow="Add an Update"
        title={listing.name}
      />
      <Card title={`Your First Review · ${longDate(review.created_at)}`} titleId="first-review">
        <div className="grid gap-2">
          <Stars rating={review.rating} />
          {words && <p className="whitespace-pre-line break-words font-body text-base text-ink">{words}</p>}
        </div>
      </Card>
      <Card as="div">
        <AddUpdateForm
          reviewId={review.id}
          savedBody={update?.body ?? ''}
          reason={update?.rejection_reason ?? null}
        />
      </Card>
    </div>
  )
}
