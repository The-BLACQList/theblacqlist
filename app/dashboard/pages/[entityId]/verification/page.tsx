import { notFound } from 'next/navigation'
import Link from 'next/link'
import type { Metadata } from 'next'

import { requireOwner } from '@/lib/dashboard/guard'
import { createClient } from '@/lib/supabase/server'
import { getRequestUser } from '@/lib/supabase/requestUser'
import { VerificationUploadForm } from '@/components/dashboard/VerificationUploadForm'
import { Card } from '@/components/signed-in/kit/Card'
import { Notice } from '@/components/signed-in/kit/Notice'
import { TEXT_LINK } from '@/components/signed-in/member/look'
import { ToolPage } from '@/components/signed-in/owner/ToolPage'

interface Props {
  params: Promise<{ entityId: string }>
}

export const metadata: Metadata = { title: 'Verification | Dashboard' }

export default async function OwnerVerificationPage({ params }: Props) {
  await requireOwner()
  const { entityId } = await params
  const supabase = await createClient()

  const { data: listing } = await supabase
    .from('listings')
    .select(
      'id, name, trust_tier, verification_status, verification_docs, verification_notes, verified_at, owner_user_id'
    )
    .eq('id', entityId)
    .is('deleted_at', null)
    .maybeSingle()

  if (!listing) notFound()

  const user = await getRequestUser()
  if (listing.owner_user_id !== user?.id) notFound()

  const { trust_tier, verification_status } = listing

  const claimed = trust_tier === 'claimed'
  const verified = claimed && verification_status === 'verified'
  const inReview =
    claimed && (verification_status === 'pending' || verification_status === 'under_review')
  return (
    <ToolPage
      page={listing}
      tool="verification"
      title="Get Verified"
      sub="A Verified badge tells members your business is real and run by you."
    >
      {!claimed && (
        <Notice
          title="Claim Your Page First"
          action={
            <Link href="/claim" className={TEXT_LINK}>
              Claim This Page
            </Link>
          }
        >
          Only a claimed page can be verified.
        </Notice>
      )}
      {verified && (
        <Notice title="Your Page Is Verified">
          {listing.verified_at
            ? `Verified on ${new Date(listing.verified_at).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}.`
            : 'Members see the Verified badge on your page.'}
        </Notice>
      )}
      {inReview && (
        <Notice title="In Review">
          We have your documents. Our team usually replies within 2 to 3 business days.
        </Notice>
      )}
      {claimed && !verified && !inReview && (
        <>
          <Card title="How It Works" titleId="verify-steps">
            <ol className="grid list-inside list-decimal gap-1 font-body text-base text-charcoal">
              <li>Upload one or more documents below.</li>
              <li>Our team reviews them within 2 to 3 business days.</li>
              <li>Once approved, your page shows a Verified badge.</li>
            </ol>
          </Card>
          <VerificationUploadForm
            listingId={entityId}
            rejectionNotes={
              verification_status === 'rejected' ? (listing.verification_notes ?? null) : null
            }
          />
        </>
      )}
    </ToolPage>
  )
}
