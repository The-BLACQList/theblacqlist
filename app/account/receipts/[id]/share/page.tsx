import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'

import { createServiceClient } from '@/lib/supabase/server'
import { getRequestUser } from '@/lib/supabase/requestUser'
import { isReceiptId } from '@/lib/spend/counted-receipt'
import { buildSupportPost, supportScreen, type SupportReceipt } from '@/lib/share/supportCard'
import { getAppUrl } from '@/lib/env'
import { yourLineHref } from '@/lib/spend/your-line'
import { SupportPostStudio } from '@/components/support-share/SupportPostStudio'
import { ReceiptLoadFailedView, ReceiptShareView } from '@/components/signed-in/member/ReceiptSubpages'

export const metadata: Metadata = { title: 'Share Your Support' }

/**
 * The support post (ticket 183): after adding a receipt, the shopper can post
 * that they supported the business. The post looks the same before and after
 * approval: no stamp (ticket 288, founder 2026-11-27: "No stamp").
 *
 * This page reads only what the post shows. It never selects the amount or
 * the receipt photo, so neither can reach the card.
 */
export default async function SupportSharePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ new?: string }>
}) {
  const [{ id }, { new: isNewParam }] = await Promise.all([params, searchParams])
  const isNew = isNewParam === '1'

  const user = await getRequestUser()
  if (!user) redirect(`/sign-in?next=/account/receipts/${id}/share`)

  if (!isReceiptId(id)) notFound()

  // receipt_uploads reads go through the service client like the list and
  // counted pages, scoped to the caller here.
  const serviceClient = createServiceClient()
  const { data, error } = await serviceClient
    .from('receipt_uploads')
    .select(
      `
      user_id,
      status,
      purchase_date,
      listing_id,
      aggregate_opt_out,
      listings ( name, slug, entity_type, cities ( name, slug, states ( code ) ) )
    `
    )
    .eq('id', id)
    .eq('user_id', user.id)
    .maybeSingle()

  if (error) console.error('[receipts/share] receipt read failed:', error.message)
  const receipt = (data ?? null) as unknown as SupportReceipt | null
  const screen = supportScreen({ readFailed: !!error, receipt, viewerId: user.id })

  if (screen === 'not_found') notFound()
  if (screen === 'redirect') redirect('/account/receipts')
  const post =
    receipt && screen === 'show' ? buildSupportPost({ origin: getAppUrl(), receipt }) : null

  if (!post) {
    // Ticket 419: the light subpage look.
    return <ReceiptLoadFailedView />
  }

  const sub =
    post.stage === 'verified'
      ? 'Share a post that you supported this business.'
      : 'Share a post that you supported this business. Your receipt is waiting for review.'

  // Ticket 419: the light subpage look.
  const title = isNew
    ? post.collective
      ? 'You Just Added to The Collective 🖤'
      : 'Receipt Added 🖤'
    : post.stage === 'verified'
      ? 'Your Receipt Is Approved'
      : 'Share Your Support'
  return (
    <ReceiptShareView
      heading={title}
      sub={sub}
      lineHref={post.collective ? yourLineHref(post.listingId) : null}
      leaveHref={isNew ? `/account/receipts?submitted=true&receipt=${id}` : '/account/receipts'}
      leaveLabel={isNew ? 'Not Now' : 'Back to Receipts'}
    >
      <SupportPostStudio post={post} />
    </ReceiptShareView>
  )
}
