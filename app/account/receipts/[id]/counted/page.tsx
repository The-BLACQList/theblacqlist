import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'

import { createServiceClient } from '@/lib/supabase/server'
import { getRequestUser } from '@/lib/supabase/requestUser'
import { receiptBusinessName } from '@/lib/spend/receipt-emails'
import { countedScreen, isReceiptId, joinedMap } from '@/lib/spend/counted-receipt'
import { getAppUrl } from '@/lib/env'
import { CountedShare } from '@/components/spend/CountedShare'
import { ReceiptCountedView, ReceiptLoadFailedView } from '@/components/signed-in/member/ReceiptSubpages'
import { buildEntityUrl } from '@/lib/listings/url'
import { supportShareHref } from '@/lib/share/supportCard'
import { yourLineHref } from '@/lib/spend/your-line'

export const metadata: Metadata = { title: 'Your Spend Is Counted' }

interface CountedRow {
  id: string
  user_id: string
  status: string
  amount_cents: number
  raw_business_name: string | null
  listing_id: string | null
  aggregate_opt_out: boolean
  listings: {
    name: string
    slug: string
    entity_type: string
    collective_name_opt_in: boolean | null
    categories: { name: string } | null
    cities: { slug: string } | null
  } | null
}

/** The counted screen (ticket 166, Part A): the moment after a receipt is approved. */
export default async function CountedReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  const user = await getRequestUser()
  if (!user) redirect(`/sign-in?next=/account/receipts/${id}/counted`)

  if (!isReceiptId(id)) notFound()

  // receipt_uploads has no UPDATE policy, so receipt reads go through the
  // service client like the list and edit pages, scoped to the caller here.
  const serviceClient = createServiceClient()
  const { data, error } = await serviceClient
    .from('receipt_uploads')
    .select(
      `
      id,
      user_id,
      status,
      amount_cents,
      raw_business_name,
      listing_id,
      aggregate_opt_out,
      listings ( name, slug, entity_type, collective_name_opt_in, categories ( name ), cities ( slug ) )
    `
    )
    .eq('id', id)
    .eq('user_id', user.id)
    .maybeSingle()

  const receipt = (data ?? null) as unknown as CountedRow | null
  const screen = countedScreen({ readFailed: !!error, receipt, viewerId: user.id })

  if (screen === 'not_found') notFound()
  if (screen === 'redirect') redirect('/account/receipts')
  if (screen === 'error' || !receipt) {
    // Ticket 419: the light subpage look.
    return <ReceiptLoadFailedView />
  }

  const businessName = receiptBusinessName(receipt.listings?.name, receipt.raw_business_name)
  const category = receipt.listings?.categories?.name ?? null
  const onMap = joinedMap(receipt)
  const offMapReason =
    receipt.listing_id === null
      ? "This business isn't on the list yet, so it counts in your total but not on the map."
      : 'You kept this receipt out of the community totals, so it counts in your total but not on the map.'

  // Ticket 419: the light subpage look.
  return (
    <ReceiptCountedView
      amountCents={receipt.amount_cents}
      businessName={businessName}
      listed={receipt.listing_id !== null}
      category={category}
      onMap={onMap}
      offMapReason={offMapReason}
      lineHref={yourLineHref(receipt.listing_id)}
      shareHref={receipt.listing_id !== null ? supportShareHref(receipt.id) : null}
      share={
        onMap ? (
          <CountedShare
            origin={getAppUrl()}
            businessName={businessName}
            businessPath={
              receipt.listings
                ? buildEntityUrl(
                    receipt.listings.entity_type,
                    receipt.listings.cities?.slug,
                    receipt.listings.slug
                  )
                : null
            }
            businessNameOptIn={receipt.listings?.collective_name_opt_in === true}
            amountCents={receipt.amount_cents}
          />
        ) : undefined
      }
    />
  )
}
