import type { Metadata } from 'next'
import { redirect } from 'next/navigation'

import { createClient, createServiceClient } from '@/lib/supabase/server'
import { getRequestUser } from '@/lib/supabase/requestUser'
import { getAppUrl, isFeatureEnabled } from '@/lib/env'
import { sortReceipts } from '@/lib/spend/my-receipts'
import { parseReceiptParam, receiptLineHref } from '@/lib/spend/your-line'
import { ReceiptsView, receiptsShow } from '@/components/signed-in/member/ReceiptsView'

export const metadata: Metadata = { title: 'My Receipts' }

interface ReceiptRow {
  id: string
  raw_business_name: string | null
  amount_cents: number
  purchase_date: string
  created_at: string
  status: string
  file_path: string | null
  rejection_reason: string | null
  listing_id: string | null
  aggregate_opt_out: boolean
  listings: { name: string } | null
}

export default async function MyReceiptsPage({
  searchParams,
}: {
  searchParams: Promise<{ submitted?: string; updated?: string; receipt?: string; show?: string }>
}) {
  const [supabase, user] = await Promise.all([createClient(), getRequestUser()])
  if (!user) redirect('/sign-in?next=/account/receipts')

  const { submitted, updated, receipt: receiptParam, show } = await searchParams
  const ownerReview = isFeatureEnabled('ownerReceiptReview')

  // receipt_uploads has no UPDATE policy, so every receipt read and write goes
  // through the service client, scoped to the caller here.
  const serviceClient = createServiceClient()
  const { data, error } = await serviceClient
    .from('receipt_uploads')
    .select(
      `
      id,
      raw_business_name,
      amount_cents,
      purchase_date,
      created_at,
      status,
      file_path,
      rejection_reason,
      listing_id,
      aggregate_opt_out,
      listings(name)
    `
    )
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })

  const receipts = error ? [] : sortReceipts((data ?? []) as unknown as ReceiptRow[])

  // Categories come from the same place CollectivePanel's do: the listing's
  // category, read as the shopper. If this read fails the rows just show
  // without a chip.
  const listingIds = [
    ...new Set(receipts.map((r) => r.listing_id).filter((v): v is string => v !== null)),
  ]
  const categoryById = new Map<string, string>()
  if (listingIds.length > 0) {
    const { data: listings } = await supabase
      .from('listings')
      .select('id, categories(name)')
      .in('id', listingIds)
    for (const l of (listings ?? []) as unknown as Array<{
      id: string
      categories: { name: string } | null
    }>) {
      if (l.categories?.name) categoryById.set(l.id, l.categories.name)
    }
  }

  // Ticket 320: the banner offers the line of the receipt it names, only when
  // that receipt is the reader's (it's in their own list) and joins the map.
  const bannerReceiptId = parseReceiptParam(receiptParam)
  const bannerReceipt = bannerReceiptId ? receipts.find((r) => r.id === bannerReceiptId) : undefined
  const bannerLineHref = bannerReceipt ? receiptLineHref(bannerReceipt) : null

  // Ticket 419: the List template.
  const kind = submitted === 'true' ? 'submitted' : updated === 'true' ? 'updated' : null
  return (
    <ReceiptsView
      receipts={receipts.map((r) => ({
        id: r.id,
        businessName: r.listings?.name ?? r.raw_business_name ?? 'A business',
        isMatched: r.listing_id !== null,
        category: r.listing_id ? (categoryById.get(r.listing_id) ?? null) : null,
        amountCents: r.amount_cents,
        purchaseDate: r.purchase_date,
        status: r.status,
        filePath: r.file_path,
        rejectionReason: r.rejection_reason,
        createdAt: r.created_at,
        lineHref: receiptLineHref(r),
      }))}
      show={receiptsShow(show)}
      loadFailed={!!error}
      banner={kind ? { kind, lineHref: bannerLineHref } : null}
      ownerReview={ownerReview}
      origin={getAppUrl()}
    />
  )
}
