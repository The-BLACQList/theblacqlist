'use client'

import Link from 'next/link'
import { useState } from 'react'

import { ReceiptReviewRow, type ReviewNotice } from '@/components/dashboard/ReceiptReviewRow'
import type { ReceiptToVerify } from '@/lib/dashboard/receiptsToVerify'
import { OWNER_CONNECTION_LABEL } from '@/lib/spend/your-line'

/**
 * The receipts waiting for this owner, plus the line that says what just
 * happened. The line lives here, not in the row: after Approve or Not Ours the
 * page refreshes and the row is gone, so a line inside it never showed
 * (found 2026-11-26, ticket 288). After an Approve that adds to the map, it
 * also offers the owner's line on The Collective (ticket 320).
 */
export function ReceiptReviewList({ receipts }: { receipts: ReceiptToVerify[] }) {
  const [notice, setNotice] = useState<ReviewNotice | null>(null)

  return (
    <>
      <div role="status" aria-live="polite">
        {notice && (
          <div className="rounded-xl border border-amber-gold/40 bg-amber-gold/10 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
            <p className="font-subhead text-sm text-brand-black">{notice.text}</p>
            {notice.lineHref && (
              <Link
                href={notice.lineHref}
                className="inline-flex items-center justify-center h-11 px-5 rounded-full bg-amber-gold hover:bg-light-gold text-brand-black font-subhead font-bold text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-gold/60"
              >
                {OWNER_CONNECTION_LABEL}
              </Link>
            )}
          </div>
        )}
      </div>

      {receipts.length === 0 ? (
        <div className="rounded-xl border border-charcoal/10 bg-white px-6 py-10 text-center">
          <p className="font-subhead text-sm font-semibold text-brand-black">
            You&apos;re all caught up
          </p>
          <p className="font-body text-xs text-charcoal-soft mt-1">
            We&apos;ll email you when a shopper uploads a receipt for your business.
          </p>
        </div>
      ) : (
        <ul className="rounded-xl border border-charcoal/10 bg-white divide-y divide-charcoal/5 overflow-hidden">
          {receipts.map((r) => (
            <li key={r.id}>
              <ReceiptReviewRow receipt={r} onDone={setNotice} />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
