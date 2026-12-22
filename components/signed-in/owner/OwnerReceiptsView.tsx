import Link from 'next/link'

import { Notice } from '@/components/signed-in/kit/Notice'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { BTN_SECONDARY, PAGE } from '@/components/signed-in/member/look'
import type { ReceiptToVerify } from '@/lib/dashboard/receiptsToVerify'
import { ADMIN_FALLBACK_DAYS } from '@/lib/spend/owner-receipts'
import { OWNER_CONNECTION_LABEL, type OwnerConnection } from '@/lib/spend/your-line'

import { OwnerReceiptList } from './OwnerReceiptList'

/**
 * Ticket 425 (Signed-In Refresh): /dashboard/receipts on the List template.
 * Drawn only while FEATURE_SIGNED_IN_REFRESH is on. Same words as the page
 * off, in the new look: the connection links are Secondary, never gold
 * (rule 7), and a load failure is the one problem Notice.
 */
export function OwnerReceiptsView({
  receipts,
  connections,
}: {
  /** Null when the list couldn't load. */
  receipts: ReceiptToVerify[] | null
  connections: OwnerConnection[]
}) {
  return (
    <div className={PAGE} data-testid="owner-receipts-view">
      <PageHeader
        eyebrow="My Business"
        title="Receipts to Review"
        sub={
          <>
            Shoppers upload receipts to show they supported you. Check each one against your own records. When you
            approve it, their purchase counts. If you haven&apos;t checked one in {ADMIN_FALLBACK_DAYS} days, The
            BLACQList team will.
          </>
        }
      />

      {connections.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {connections.map((c) => (
            <Link key={c.listingId} href={c.href} className={BTN_SECONDARY}>
              {OWNER_CONNECTION_LABEL}
              {connections.length > 1 ? (
                <span>&nbsp;at {c.listingName}</span>
              ) : (
                <span className="sr-only"> at {c.listingName}</span>
              )}
            </Link>
          ))}
        </div>
      )}

      {receipts === null ? (
        <Notice tone="problem" alert title="We Couldn't Load Your Receipts">
          Refresh the page to try again.
        </Notice>
      ) : (
        <OwnerReceiptList receipts={receipts} />
      )}

      <p className="max-w-[60ch] font-subhead text-sm text-charcoal">
        You see the receipt, the amount, the date and the shopper&apos;s first name and last initial, only so you can
        check it. Please don&apos;t save or share them.
      </p>
    </div>
  )
}
