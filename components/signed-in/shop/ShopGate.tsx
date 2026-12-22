import Link from 'next/link'

import { EmptyState } from '@/components/signed-in/kit/EmptyState'
import { PageHeader } from '@/components/signed-in/kit/PageHeader'
import { BTN_PRIMARY, PAGE } from '@/components/signed-in/member/look'
import { PageChips } from '@/components/signed-in/shop/PageChips'

/** Ticket 430: a Shop tool before selling opens to sellers at all. */
export function SellingClosed({ title }: { title: string }) {
  return (
    <div className={PAGE}>
      <PageHeader eyebrow="My Business" title={title} />
      <EmptyState
        title="Selling Is Not Open Yet"
        body="We will email you when selling in the Shop opens."
      />
    </div>
  )
}

/** Ticket 430: a Shop tool on a page whose plan can't sell. One card, one action. */
export function SellUpgrade({
  title,
  pages,
  pageId,
  hrefFor,
  testId,
  cardTestId,
  chooserTestId,
}: {
  title: string
  pages: { id: string; name: string }[]
  pageId: string
  hrefFor: (id: string) => string
  testId?: string
  cardTestId?: string
  chooserTestId?: string
}) {
  return (
    <div className={PAGE} data-testid={testId}>
      <PageHeader
        eyebrow="My Business"
        title={title}
        sub={pages.find((p) => p.id === pageId)?.name}
      />
      <PageChips pages={pages} currentId={pageId} hrefFor={hrefFor} testId={chooserTestId} />
      <div data-testid={cardTestId}>
        <EmptyState
          title="Selling in the Shop Starts on Growth"
          body="Growth and Premium pages get a storefront and can sell in the Shop with one cart."
          actions={
            <Link href={`/dashboard/upgrade?page=${pageId}`} className={BTN_PRIMARY}>
              See Plans
            </Link>
          }
        />
      </div>
    </div>
  )
}
