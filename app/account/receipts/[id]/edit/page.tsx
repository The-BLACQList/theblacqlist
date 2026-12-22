import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'

import { createServiceClient } from '@/lib/supabase/server'
import { getRequestUser } from '@/lib/supabase/requestUser'
import { ReceiptSubmissionForm } from '@/components/spend/ReceiptSubmissionForm'
import { isFeatureEnabled } from '@/lib/env'
import { pendingReviewLine } from '@/lib/spend/owner-receipts'
import { unlistedWait } from '@/lib/spend/unlisted'
import { ReceiptFormView } from '@/components/signed-in/member/ReceiptSubpages'

export const metadata: Metadata = { title: 'Edit Your Receipt' }

interface ListingJoin {
  id: string
  name: string
  cities: { name: string } | null
}

export default async function EditReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  const user = await getRequestUser()
  if (!user) redirect(`/sign-in?next=/account/receipts/${id}/edit`)

  // Same route the account list and the write action take: receipt_uploads
  // carries owner SELECT/INSERT policies but no UPDATE policy, so ownership is
  // enforced here by scoping the query to the caller rather than by RLS.
  const serviceClient = createServiceClient()
  const { data: receipt } = await serviceClient
    .from('receipt_uploads')
    .select(
      `
      id,
      raw_business_name,
      amount_cents,
      purchase_date,
      notes,
      aggregate_opt_out,
      status,
      file_path,
      rejection_reason,
      listing_id,
      created_at,
      listings ( id, name, cities ( name ) )
    `
    )
    .eq('id', id)
    .eq('user_id', user.id)
    .maybeSingle()

  // A receipt belonging to someone else is genuinely not found here, rather
  // than forbidden — a 403 would confirm the row exists.
  if (!receipt) notFound()

  // An approved receipt is locked for the same reason the action refuses it:
  // its amount is already folded into the community totals. Send the user back
  // to the list instead of rendering a form whose save can only fail. A
  // rejected one can be fixed and resent (ticket 164).
  if (receipt.status !== 'pending_review' && receipt.status !== 'rejected') {
    redirect('/account/receipts')
  }
  // Ticket 293: an unlisted receipt past its wait can't be saved either (the
  // action refuses it), so don't show a form whose save can only fail.
  if (unlistedWait(receipt, new Date()) === 'stopped') {
    redirect('/account/receipts')
  }
  const needsFix = receipt.status === 'rejected'
  const ownerReview = isFeatureEnabled('ownerReceiptReview')

  const listing = receipt.listings as unknown as ListingJoin | null

  // Ticket 419: the light subpage look.
  return (
    <ReceiptFormView
      title={needsFix ? 'Fix and Resend' : 'Edit Your Receipt'}
      sub={
        needsFix
          ? `Fix what's below and send it back. ${pendingReviewLine(ownerReview)}`
          : 'Fix anything you entered wrong. You can edit while it is still waiting.'
      }
      fixReason={needsFix ? (receipt.rejection_reason ?? 'Check the amount, date and photo.') : null}
    >
      <ReceiptSubmissionForm
        receipt={{
          id: receipt.id,
          rawBusinessName: receipt.raw_business_name,
          listing: listing
            ? { id: listing.id, name: listing.name, cityName: listing.cities?.name ?? null }
            : null,
          amountCents: receipt.amount_cents,
          purchaseDate: receipt.purchase_date,
          notes: receipt.notes,
          aggregateOptOut: receipt.aggregate_opt_out,
          hasFile: receipt.file_path !== null,
          needsFix,
        }}
        ownerReview={ownerReview}
      />
    </ReceiptFormView>
  )
}
