import Link from 'next/link'
import type { ReactNode } from 'react'
import { Check } from 'lucide-react'

import { Card } from '@/components/signed-in/kit/Card'
import { Notice } from '@/components/signed-in/kit/Notice'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { Tag } from '@/components/signed-in/kit/Tag'
import { formatDollarsExact } from '@/lib/spend/personal-spend'
import { CONNECTION_LABEL } from '@/lib/spend/your-line'

import { BTN_PRIMARY, TEXT_LINK } from './look'

/**
 * Ticket 419: the receipt subpages (Add, Edit, Counted, Share) in the light
 * treatment: the My Account eyebrow, a way back to the list, a Jost h1, and
 * today's form or content inside. Shown only while FEATURE_SIGNED_IN_REFRESH
 * is on; each page keeps today's markup otherwise.
 */

const BACK = { href: '/account/receipts', label: 'Back to Receipts' }

/** The subpages are a single column, narrower than the lists. */
const COLUMN = 'mx-auto flex max-w-[640px] flex-col gap-6'

function Shell({ title, sub, testId, children }: { title: string; sub?: ReactNode; testId: string; children: ReactNode }) {
  return (
    <div className={COLUMN} data-testid={testId}>
      <PageHeader eyebrow="My Account" title={title} sub={sub} back={BACK} />
      {children}
    </div>
  )
}

/** Add a Receipt and Edit Your Receipt: today's form, in one card. */
export function ReceiptFormView({
  title,
  sub,
  fixReason,
  children,
}: {
  title: string
  sub: string
  /** Set only for a receipt sent back with a fix: today's reason, or the fallback. */
  fixReason?: string | null
  children: ReactNode
}) {
  return (
    <Shell title={title} sub={sub} testId="receipt-form-view">
      {fixReason && (
        <Notice tone="problem" title="What to Fix">
          {fixReason}
        </Notice>
      )}
      <Card>{children}</Card>
    </Shell>
  )
}

/** The counted screen (ticket 166) in the new look: the ring, the amount, the way on. */
export function ReceiptCountedView({
  amountCents,
  businessName,
  listed,
  category,
  onMap,
  offMapReason,
  lineHref,
  shareHref,
  share,
}: {
  amountCents: number
  businessName: string
  /** On The BLACQList: off the list, the Tag says so. */
  listed: boolean
  category: string | null
  onMap: boolean
  offMapReason: string
  lineHref: string
  /** Support posts only name businesses on the list (ticket 183). */
  shareHref: string | null
  /** Today's CountedShare, only when the receipt joined the map. */
  share?: ReactNode
}) {
  return (
    <Shell title={onMap ? 'Your Spend Joined the Map' : 'Your Spend Is Counted'} sub={onMap ? undefined : offMapReason} testId="receipt-counted-view">
      <Card>
        <div className="flex flex-col items-center gap-2 text-center">
          {/* The ring draws in once. Reduced motion gets the finished ring. */}
          <div className="relative size-28" aria-hidden="true">
            <svg viewBox="0 0 120 120" className="size-full -rotate-90">
              <circle cx="60" cy="60" r="52" className="fill-none stroke-amber-gold/20" strokeWidth="8" />
              <circle
                cx="60"
                cy="60"
                r="52"
                pathLength={100}
                className="blacq-counted-ring fill-none stroke-amber-gold"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray="100"
              />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center">
              <Check className="size-10 text-ink" strokeWidth={2.5} />
            </span>
          </div>
          <p className="mt-4 font-headline text-4xl font-medium text-ink tabular-nums">{formatDollarsExact(amountCents)}</p>
          <p className="font-subhead text-base text-ink">at {businessName}</p>
          {!listed ? <Tag>Not on the List Yet</Tag> : category ? <Tag>{category}</Tag> : null}

          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
            {onMap ? (
              <>
                <Link href={lineHref} className={BTN_PRIMARY}>
                  {CONNECTION_LABEL}
                </Link>
                <Link href="/account/receipts" className={TEXT_LINK}>
                  My Receipts
                </Link>
              </>
            ) : (
              <Link href="/account/receipts" className={BTN_PRIMARY}>
                See My Receipts
              </Link>
            )}
          </div>

          <p className="font-body text-base text-charcoal">Nobody’s name is shown.</p>

          {shareHref && (
            <Link href={shareHref} className={TEXT_LINK}>
              Share Your Support Post
            </Link>
          )}
        </div>
        {share}
      </Card>
    </Shell>
  )
}

/** The support post (ticket 183) in the new look. Today's studio is the content. */
export function ReceiptShareView({
  heading,
  sub,
  lineHref,
  leaveHref,
  leaveLabel,
  children,
}: {
  heading: string
  sub: string
  /** The shopper's own line on The Collective, only when the receipt joins the map. */
  lineHref: string | null
  leaveHref: string
  leaveLabel: string
  children: ReactNode
}) {
  return (
    <Shell title={heading} sub={sub} testId="receipt-share-view">
      {lineHref && (
        <div>
          <Link href={lineHref} className={BTN_PRIMARY}>
            {CONNECTION_LABEL}
          </Link>
        </div>
      )}
      <Card>{children}</Card>
      <div>
        <Link href={leaveHref} className={TEXT_LINK}>
          {leaveLabel}
        </Link>
      </div>
    </Shell>
  )
}

/** Counted and Share, when the receipt can't be read. Today's words, in Title Case. */
export function ReceiptLoadFailedView() {
  return (
    <div className="mx-auto flex max-w-[640px] flex-col gap-6" data-testid="receipt-load-failed" role="alert">
      <PageHeader
        eyebrow="My Account"
        title="We Couldn't Load This Receipt"
        sub="Something went wrong on our end. Try again in a moment."
        back={BACK}
      />
    </div>
  )
}
