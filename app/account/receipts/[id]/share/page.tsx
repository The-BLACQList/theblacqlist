import Link from 'next/link'
import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { AlertCircle } from 'lucide-react'

import { createClient, createServiceClient } from '@/lib/supabase/server'
import { isReceiptId } from '@/lib/spend/counted-receipt'
import { buildSupportPost, supportScreen, type SupportReceipt } from '@/lib/share/supportCard'
import { getAppUrl } from '@/lib/env'
import { CONNECTION_LABEL, yourLineHref } from '@/lib/spend/your-line'
import { SupportPostStudio } from '@/components/support-share/SupportPostStudio'

export const metadata: Metadata = { title: 'Share Your Support' }

const primaryBtnCls =
  'inline-flex items-center justify-center gap-2 h-11 px-5 rounded-full bg-amber-gold hover:bg-light-gold text-brand-black font-subhead font-bold text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold/60'

const linkCls =
  'inline-flex items-center min-h-11 font-subhead text-sm font-semibold text-amber-700 underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold/60 rounded'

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

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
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
    return (
      <main>
        <div className="max-w-[560px] mx-auto">
          <div
            role="alert"
            className="rounded-xl bg-white border border-charcoal/10 px-5 py-12 flex flex-col items-center text-center gap-3"
          >
            <AlertCircle className="size-10 text-charcoal" aria-hidden="true" />
            <h1 className="font-headline text-xl text-brand-black">
              We couldn&apos;t load this receipt.
            </h1>
            <p className="font-body text-sm text-charcoal max-w-sm">
              Something went wrong on our end. Try again in a moment.
            </p>
            <Link href="/account/receipts" className={linkCls}>
              Back to My Receipts
            </Link>
          </div>
        </div>
      </main>
    )
  }

  const heading = isNew
    ? post.collective
      ? 'You just added to The Collective 🖤'
      : 'Receipt added 🖤'
    : post.stage === 'verified'
      ? 'Your Receipt Is Approved'
      : 'Share your support'

  const sub =
    post.stage === 'verified'
      ? 'Share a post that you supported this business.'
      : 'Share a post that you supported this business. Your receipt is waiting for review.'

  return (
    <main>
      <div className="max-w-[560px] mx-auto">
        <section className="rounded-2xl bg-white border border-charcoal/10 px-5 py-8 sm:px-10 flex flex-col gap-6">
          <div className="text-center">
            <h1 className="font-headline text-2xl text-brand-black">{heading}</h1>
            <p className="font-body text-sm text-charcoal mt-2">{sub}</p>
            {/* Ticket 298 → 320: the shopper's own line on The Collective, the
                page's main button, only when the receipt joins the map. Dashed
                in review, gold once counted (founder 2026-12-05). */}
            {post.collective && (
              <div className="mt-5">
                <Link href={yourLineHref(post.listingId)} className={primaryBtnCls}>
                  {CONNECTION_LABEL}
                </Link>
              </div>
            )}
          </div>

          <SupportPostStudio post={post} />

          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-1">
            <Link
              href={isNew ? `/account/receipts?submitted=true&receipt=${id}` : '/account/receipts'}
              className={linkCls}
            >
              {isNew ? 'Not Now' : 'Back to My Receipts'}
            </Link>
          </div>
        </section>
      </div>
    </main>
  )
}
