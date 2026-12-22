import type { Count, MarketplaceOverview } from '@/lib/admin/marketplaceOverview'
import { ListRow, ListRows } from '@/components/signed-in/kit/ListRow'
import { MK_SECTION } from '@/components/admin/marketplace/look'

interface ReviewCounts {
  toReview: number
  waitingOnSeller: number
  reportedProducts: number
  heldPhotos: number
}

export const waitingWords = (n: Count) =>
  n === null
    ? 'Couldn’t Load the Count'
    : n > 0
      ? `${n.toLocaleString('en-US')} Waiting`
      : 'None Waiting'

/** "1 Reported Product · 2 Held Photos", with the zeros left out. */
export function reviewDetail(c: ReviewCounts): string {
  const part = (n: number, one: string, many = `${one}s`) =>
    n > 0 ? `${n} ${n === 1 ? one : many}` : null
  return [
    part(c.reportedProducts, 'Reported Product'),
    part(c.heldPhotos, 'Held Photo'),
    part(c.waitingOnSeller, 'Waiting on Seller', 'Waiting on Sellers'),
  ]
    .filter(Boolean)
    .join(' · ')
}

/**
 * Founder, 2026-12-22: "the links at the top are unclear". Each page now says
 * what it is for and whether anything waits there. New look only.
 */
export function MarketplaceRows({
  overview,
  review,
}: {
  overview: MarketplaceOverview
  review: ReviewCounts
}) {
  const detail = reviewDetail(review)
  const waiting: { title: string; href: string; sub: string; n: Count; more?: string }[] = [
    {
      title: 'Product Review',
      href: '/admin/marketplace/review',
      sub: 'Approve or turn down new products, held photos and products shoppers reported.',
      n: review.toReview,
      more: detail,
    },
    {
      title: 'Cases and Disputes',
      href: '/admin/marketplace/cases',
      sub: 'Settle order problems, answer card disputes and refund an order.',
      n: overview.casesWaiting,
    },
    {
      title: 'Brand Claims',
      href: '/admin/marketplace/directory/claims',
      sub: 'Check people who ask to manage a brand in the Brand Directory.',
      n: overview.brandClaims,
    },
    {
      title: 'Stockists',
      href: '/admin/marketplace/stockists',
      sub: 'Approve stores that carry a product, and check ones shoppers say aren’t there.',
      n: overview.stockists,
    },
  ]
  return (
    <>
      <section aria-labelledby="waiting-heading" className="space-y-3">
        <h2 id="waiting-heading" className={MK_SECTION}>
          Needs Your Decision
        </h2>
        <ListRows>
          {waiting.map(({ title, href, sub, n, more }) => (
            <ListRow
              key={href}
              title={title}
              href={href}
              sub={
                <>
                  {sub}
                  {more && <span className="block font-semibold text-ink">{more}</span>}
                </>
              }
              meta={waitingWords(n)}
              strong={n !== 0}
            />
          ))}
        </ListRows>
      </section>
      <section aria-labelledby="manage-heading" className="space-y-3">
        <h2 id="manage-heading" className={MK_SECTION}>
          Look Up and Manage
        </h2>
        <ListRows>
          <ListRow
            title="Shop Orders"
            href="/admin/marketplace/orders"
            sub="Find an order, see its payouts, hold them or cancel a part."
          />
          <ListRow
            title="Brand Directory"
            href="/admin/marketplace/directory"
            sub="Add and edit Black-owned brands we point to but don’t sell for."
          />
        </ListRows>
      </section>
    </>
  )
}
